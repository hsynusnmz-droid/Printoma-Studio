'use client';

import { getGoogleFontsUrl } from '@/config/fonts';

export function FontLoader() {
    return (
        <link
            href={getGoogleFontsUrl()}
            rel="stylesheet"
        />
    );
}
