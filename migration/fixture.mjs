// Fixed, invented snapshot. The proofs stand in for separately checked historical records.
export function fixture() {
  const image =
    'https://images.openfoodfacts.org/images/products/200/000/000/0077/front_de.1.200.jpg';
  return {
    snapshot: 'A13-v1',
    users: [
      {
        _id: 'A',
        provider_id: '42',
        first_name: 'Beispiel',
        last_name: 'Eins',
        email: 'gleich@example.invalid',
        profile_image: 'https://example.invalid/profile',
        createdAt: '2024-01-01T10:00:00Z',
        updatedAt: '2024-02-01T10:00:00Z',
        products: [
          {
            _id: 'p1',
            ean: 2000000000008,
            name: 'Testdrink',
            brand: 'A',
            description: 'Kleine Packung',
            image: 'https://example.invalid/drink',
            public_id: 'drink',
            user_rating: 5,
            user_note: 'Für den Kaffee',
            createdAt: '2024-01-02T10:00:00Z',
            updatedAt: '2024-02-01T10:00:00Z',
          },
          { _id: 'p2', ean: 36000291452, name: 'Saft', user_rating: 0, user_note: 'Kühl lagern' },
          { _id: 'p3', ean: 2000000000077, name: 'Testdrink', image },
          {
            _id: 'p4',
            name: 'Brot',
            public_id: 'missing',
            image: 'https://example.invalid/missing',
          },
        ],
      },
      {
        _id: 'B',
        provider_ids: ['42'],
        email: 'gleich@example.invalid',
        products: [
          { _id: 'p1', ean: 2000000000008, name: 'Testdrink', user_rating: 2, user_note: 'Zu süß' },
          { _id: 'p2', ean: 2000000000092, name: 'Keks', user_rating: 3.5 },
        ],
      },
      {
        _id: 'C',
        provider_id: '77',
        email: 'gleich@example.invalid',
        products: [{ _id: 'p1', name: 'Tee', user_note: 'Privat', user_rating: 4 }],
      },
    ],
    proofs: [
      { user: 'A', provider: 'google', subject: '42' },
      { user: 'B', provider: 'github', subject: '42' },
    ],
    media: [
      {
        user: 'A',
        product: 'p1',
        public_id: 'drink',
        // Synthetic 2x1 and 1x1 portable pixmaps, kept as bytes throughout the rehearsal.
        original: Buffer.from('P3\n2 1\n255\n255 0 0  0 255 0\n'),
        preview: Buffer.from('P3\n1 1\n255\n128 128 0\n'),
      },
      { user: 'A', product: 'p4', public_id: 'missing' },
      { user: 'A', product: 'p3', image, source: 'Open Food Facts', license: 'CC BY-SA 3.0' },
    ],
  };
}
