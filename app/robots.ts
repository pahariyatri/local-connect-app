import type { MetadataRoute } from 'next'

// export default function robots(): MetadataRoute.Robots {
//     return {
//         rules: [
//             {
//                 userAgent: 'Googlebot',
//                 allow: ['/'],
//                 disallow: '/private/',
//             },
//             {
//                 userAgent: ['Applebot', 'Bingbot'],
//                 disallow: ['/'],
//             },
//         ],
//         sitemap: 'https://pahariyatri.com/sitemap.xml',
//     }
// }

export default function robots(): MetadataRoute.Robots {
    // Staging is never indexed (it lists preview profiles of vendors still in talks).
    if (process.env.NEXT_PUBLIC_APP_ENV === 'staging') {
        return { rules: { userAgent: '*', disallow: ['/'] } }
    }
    return {
        rules: {
            userAgent: '*',
            allow: ['/', '/api/og/*'],
            // Private/authenticated surfaces must never be indexed.
            // Paths are unprefixed (English-only app).
            disallow: [
                '/auth/',
                '/profile',
                '/admin',
                '/bookings',
                '/request',  // also covers /requests
                '/checkout',
                '/claim/',
                // NOTE: /vendor/onboarding is intentionally NOT disallowed
                // — it's the public "Become a Partner" signup page (linked
                // from the footer), the main organic-search entry point for
                // vendor acquisition. Only the authenticated dashboard
                // surfaces below stay blocked.
                '/vendor/dashboard',
                '/vendor/payouts',
                '/vendor/calendar',
                '/vendor/contracts',
                '/vendor/partnerships',
                '/vendor/services',
                '/vendor/bookings',
                '/vendor/requests',
                // Internal engineering docs (architecture, state management,
                // component conventions) served on the public frontend for
                // the team, not traveler-facing content.
                '/docs',
            ],
        },
        sitemap: `https://app.pahariyatri.com/sitemap.xml`,
        host: 'https://app.pahariyatri.com',
    }
}