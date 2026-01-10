import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
    // Skip middleware for API routes and static files
    const pathname = request.nextUrl.pathname;

    // Create response to pass through
    const response = NextResponse.next({
        request: {
            headers: request.headers,
        },
    });

    try {
        const supabase = createServerClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
            {
                cookies: {
                    getAll() {
                        return request.cookies.getAll();
                    },
                    setAll(cookiesToSet) {
                        cookiesToSet.forEach(({ name, value, options }) => {
                            response.cookies.set(name, value, options);
                        });
                    },
                },
            }
        );

        // Refresh session if expired
        const { data: { user } } = await supabase.auth.getUser();

        // Protected Routes - only check specific paths
        const protectedPaths = ['/my-designs'];
        const isProtectedRoute = protectedPaths.some(path =>
            pathname.startsWith(path)
        );

        if (isProtectedRoute && !user) {
            const loginUrl = new URL('/login', request.url);
            loginUrl.searchParams.set('redirect', pathname);
            return NextResponse.redirect(loginUrl);
        }

        // Redirect logged-in users away from auth pages
        const authPaths = ['/login', '/signup'];
        const isAuthRoute = authPaths.some(path =>
            pathname === path || pathname.startsWith(path + '/')
        );

        if (isAuthRoute && user) {
            return NextResponse.redirect(new URL('/', request.url));
        }

        return response;

    } catch (error) {
        // If Supabase fails, just continue without auth check
        console.error('Middleware auth error:', error);
        return response;
    }
}

export const config = {
    matcher: [
        /*
         * Match all request paths except:
         * - _next/static (static files)
         * - _next/image (image optimization files)
         * - favicon.ico (favicon file)
         * - public files (images, etc.)
         */
        '/((?!_next/static|_next/image|favicon.ico|api|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
    ],
};
