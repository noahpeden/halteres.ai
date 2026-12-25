export default function manifest() {
  return {
    name: 'Halteres',
    short_name: 'Halteres',
    description: 'Plan your training, adjust workouts and track results.',
    start_url: '/',
    display: 'standalone',
    background_color: '#210634',
    theme_color: '#210634',
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
      },
    ],
  };
}
