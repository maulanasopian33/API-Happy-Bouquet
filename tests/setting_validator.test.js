const { settingsSchema } = require('../src/validators/settingValidator');

describe('Validasi konten FAQ dan kebijakan privasi', () => {
  it('menerima FAQ valid dan daftar kosong, menolak bentuk yang salah', () => {
    expect(settingsSchema.safeParse({ store_faqs: '[{"q":"Kapan?","a":"Besok."}]' }).success).toBe(true);
    expect(settingsSchema.safeParse({ store_faqs: '[]' }).success).toBe(true);
    expect(settingsSchema.safeParse({ store_faqs: '[{"q":" ","a":"Jawaban"}]' }).success).toBe(false);
    expect(settingsSchema.safeParse({ store_faqs: 'bukan-json' }).success).toBe(false);
  });

  it('menerima privasi legacy dan bagian valid, serta menolak bagian kosong', () => {
    expect(settingsSchema.safeParse({ page_privacy_content: 'Teks kebijakan lama.' }).success).toBe(true);
    expect(settingsSchema.safeParse({ page_privacy_content: '[{"title":"Data","content":"Pengiriman."}]' }).success).toBe(true);
    expect(settingsSchema.safeParse({ page_privacy_content: '[]' }).success).toBe(true);
    expect(settingsSchema.safeParse({ page_privacy_content: '[{"title":"Data","content":" "}]' }).success).toBe(false);
  });
});

describe('Validasi konten Tentang Kami', () => {
  it('menerima cerita lama dan konten baru dengan path media serta CTA internal', () => {
    expect(settingsSchema.safeParse({
      about_brand_story: JSON.stringify({ story_p1: 'Cerita lama.' }),
      about_values: JSON.stringify([{ title: 'Kualitas', desc: 'Dirangkai dengan teliti.' }]),
    }).success).toBe(true);
    expect(settingsSchema.safeParse({
      about_brand_story: JSON.stringify({ story_p1: 'Cerita brand.', image_url: '' }),
      about_values: '[]',
    }).success).toBe(true);
    expect(settingsSchema.safeParse({
      about_brand_story: JSON.stringify({
        title: 'Tentang kami',
        subtitle: 'Dirangkai dengan hati',
        story_p1: 'Cerita brand.',
        image_url: '/public/uploads/media/about.jpg',
        image_alt: 'Buket bunga',
        cta_text: 'Jelajahi koleksi',
        cta_target: '/products',
        values_title: 'Nilai kami',
        values_description: 'Prinsip yang kami pegang.',
      }),
      about_values: '[]',
    }).success).toBe(true);
  });

  it('menolak URL gambar eksternal, traversal, target eksternal, dan konten di luar batas', () => {
    const validStory = { story_p1: 'Cerita brand.' };
    expect(settingsSchema.safeParse({
      about_brand_story: JSON.stringify({ ...validStory, image_url: 'https://example.com/image.jpg' }),
    }).success).toBe(false);
    expect(settingsSchema.safeParse({
      about_brand_story: JSON.stringify({ ...validStory, image_url: 'public/uploads/../private.jpg' }),
    }).success).toBe(false);
    expect(settingsSchema.safeParse({
      about_brand_story: JSON.stringify({ ...validStory, cta_target: 'https://example.com' }),
    }).success).toBe(false);
    expect(settingsSchema.safeParse({
      about_values: JSON.stringify([{ title: ' ', desc: 'Tidak valid.' }]),
    }).success).toBe(false);
    expect(settingsSchema.safeParse({
      about_brand_story: JSON.stringify({ story_p1: 'x'.repeat(2001) }),
    }).success).toBe(false);
  });
});

it.each(['shipping', 'returns', 'terms', 'privacy'])('memvalidasi isi halaman %s dan batas byte MySQL', page => {
  const accepts = value => settingsSchema.safeParse({ ['page_' + page + '_content']: value }).success;
  for (const value of ['teks lama', '"teks lama"', '[]', '[{"content":"Isi"}]']) expect(accepts(value)).toBe(true);
  for (const value of ['[{"content":', '{}', '[{"content":" "}]', '字'.repeat(22000),
    JSON.stringify(Array(31).fill({content:'isi'})), JSON.stringify([{content:'x'.repeat(10001)}])]) {
    expect(accepts(value)).toBe(false);
  }
});
