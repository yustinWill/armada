<?php

use App\Http\Middleware\DevLogin;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\UseCompany;
use App\Support\CrashAlert;
use Illuminate\Contracts\Auth\Middleware\AuthenticatesRequests;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Illuminate\Routing\Middleware\SubstituteBindings;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\HttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->encryptCookies(except: ['tz']); // the viewer's zone, set by the browser (App\Support\BusinessTime::clientZone)
        $middleware->web(append: [DevLogin::class, HandleInertiaRequests::class]);
        $middleware->redirectGuestsTo('/masuk');
        $middleware->redirectUsersTo('/');
        $middleware->prependToPriorityList(SubstituteBindings::class, UseCompany::class);
        // sign the visitor in before `auth` checks, so a link straight to a page opens it rather than bouncing via /masuk
        $middleware->prependToPriorityList(AuthenticatesRequests::class, DevLogin::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->report(fn (Throwable $e) => CrashAlert::send($e)); // then logged as usual
        // a refused action on the new pages: a toast for a form post, a plain page for a visit
        $exceptions->render(function (HttpException $e, Request $request) {
            if (! $request->header('X-Inertia') || ! in_array($e->getStatusCode(), [403, 409], true)) {
                return null;
            }
            $message = $e->getMessage() ?: ($e->getStatusCode() === 403 ? 'Peran Anda tidak boleh melakukan ini.' : 'Tidak bisa diproses.');

            return $request->isMethod('GET')
                ? Inertia\Inertia::render('error', ['status' => $e->getStatusCode(), 'message' => $message])->toResponse($request)->setStatusCode($e->getStatusCode())
                : back()->with('error', $message);
        });
        // session token refused (expired, or another app on this host replaced its cookie): back to the form as a failed save.
        // It must carry an error: a plain redirect counts as success, so the form would reset and what was typed would go.
        $exceptions->respond(function (Response $response) {
            $message = 'Sesi Anda sudah diperbarui, jadi ini belum tersimpan. Periksa isian, lalu tekan simpan sekali lagi.';

            return $response->getStatusCode() === 419 ? back()->withErrors(['session' => $message])->with('error', $message) : $response;
        });
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
