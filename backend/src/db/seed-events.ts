import { pool } from "./pool";

async function seedEvents() {
  const { rowCount } = await pool.query(`
    INSERT INTO events
      (code, name, venue, category, starts_at, ticket_price, available_seats)
    VALUES
      ('TECH001', 'Developer Summit 2026',
       'India Habitat Centre, New Delhi', 'Technology',
       NOW() + INTERVAL '5 days', 49900, 120),
      ('MUS001', 'An Evening of Jazz',
       'The Piano Man, New Delhi', 'Music',
       NOW() + INTERVAL '7 days', 129900, 45),
      ('DES001', 'Design & Build',
       'WeWork, Bengaluru', 'Workshop',
       NOW() + INTERVAL '9 days', 79900, 30),
      ('BUS001', 'The Startup Meetup',
       'Cyber Hub, Gurugram', 'Networking',
       NOW() + INTERVAL '10 days', 0, 80),
      ('TECH002', 'Beyond the Database',
       'Koramangala, Bengaluru', 'Technology',
       NOW() + INTERVAL '12 days', 99900, 60),
      ('ART001', 'The Art of Slow Living',
       'Sunder Nursery, New Delhi', 'Art',
       NOW() + INTERVAL '14 days', 39900, 25),
      ('MUS002', 'Acoustic Under the Stars',
       'DLF Avenue, New Delhi', 'Music',
       NOW() + INTERVAL '16 days', 149900, 0),
      ('TECH003', 'Open Source Weekend',
       'HITEC City, Hyderabad', 'Technology',
       NOW() + INTERVAL '18 days', 0, 150),
      ('WRK001', 'Introduction to Pottery',
       'Clay Studio, Gurugram', 'Workshop',
       NOW() + INTERVAL '20 days', 89900, 3),
      ('FOOD001', 'Delhi Food Festival',
       'Jawaharlal Nehru Stadium, New Delhi', 'Food',
       NOW() + INTERVAL '22 days', 29900, 500),
      ('BUS002', 'Founders After Hours',
       'Indiranagar, Bengaluru', 'Networking',
       NOW() + INTERVAL '24 days', 199900, 40),
      ('TECH004', 'Engineering at Scale',
       'HITEC City, Hyderabad', 'Technology',
       NOW() + INTERVAL '28 days', 249900, 200)
    ON CONFLICT (code) DO NOTHING
  `);

  console.log(`Sample events added: ${rowCount}`);
}

seedEvents()
  .finally(() => pool.end())
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "Event seed failed");
    process.exitCode = 1;
  });
