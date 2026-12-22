// Development seed: one test account for every role, so Flow 1 can be tried
// right after cloning (docs/flow-1.md, section 10).
//
// - Runs at the end of `npm run migrate`, and on its own with `npm run seed`.
// - Never runs when NODE_ENV=production.
// - Safe to run again: rows are matched by email and slug, so nothing is doubled.
//   Running it again resets the test passwords and listings to the values below.
//
// All companies and people are made up. `.test` addresses can never receive email.
// The password is a public test value, not a secret.
import { fileURLToPath } from 'node:url';
import { connectDatabase, closeDatabase } from '../config/database.js';
import { env } from '../config/env.js';
import { hashPassword } from '../services/auth/password.js';

export const SEED_PASSWORD = 'archmakers-dev';

export const SEED_USERS = [
  { email: 'lea.hoffmann@archmakers.test', name: 'Lea Hoffmann', role: 'architect' },
  { email: 'jonas.becker@archmakers.test', name: 'Jonas Becker', role: 'architect' },
  { email: 'druckwerk@archmakers.test', name: 'Sven Albrecht', role: 'maker' },
  { email: 'hamburg-nord@archmakers.test', name: 'Mareike Jansen', role: 'maker' },
  { email: 'krasniqi@archmakers.test', name: 'Arben Krasniqi', role: 'maker' },
  { email: 'admin@archmakers.test', name: 'ArchMakers Admin', role: 'admin' },
];

// One claimed listing per maker account (rule: maker accounts exist only through a claimed listing)
export const SEED_MAKERS = [
  {
    ownerEmail: 'druckwerk@archmakers.test',
    name: '3D-Druckwerk Berlin',
    slug: '3d-druckwerk-berlin',
    city: 'Berlin',
    description: 'Resin and FDM prints of competition and massing models.',
    categories: ['3d_printing'],
    materials: ['White resin', 'PLA'],
    scaleFrom: 50,
    scaleTo: 1000,
    leadTimeDays: 5,
    express: 1,
    priceLevel: 'medium',
    languages: 'de,en',
  },
  {
    ownerEmail: 'hamburg-nord@archmakers.test',
    name: 'Architekturmodelle Hamburg Nord',
    slug: 'architekturmodelle-hamburg-nord',
    city: 'Hamburg',
    description: 'Large urban and site models printed in sections.',
    categories: ['3d_printing'],
    materials: ['White resin', 'Grey PLA'],
    scaleFrom: 100,
    scaleTo: 2000,
    leadTimeDays: 7,
    express: 0,
    priceLevel: 'low',
    languages: 'de',
  },
  {
    ownerEmail: 'krasniqi@archmakers.test',
    name: 'Modellbau Krasniqi-Dervishaj GmbH',
    slug: 'modellbau-krasniqi-dervishaj',
    city: 'Leipzig',
    description: 'Hand-built presentation models with laser-cut facades.',
    categories: ['laser_cutting', 'model_studio'],
    materials: ['Greyboard', 'Birch plywood', 'Acrylic'],
    scaleFrom: 50,
    scaleTo: 500,
    leadTimeDays: 10,
    express: 0,
    priceLevel: 'high',
    languages: 'de,en,sq',
  },
];

// Listings nobody owns yet, to try claiming (docs/flow-2.md, section 10). Added only
// when missing, so running the seed again never undoes a claim. The phone numbers are
// made up for testing.
export const SEED_UNCLAIMED = [
  {
    name: 'Modellwerkstatt München-Giesing GmbH',
    slug: 'modellwerkstatt-muenchen-giesing',
    city: 'Munich',
    website: 'https://www.modellwerkstatt-giesing.test',
    email: 'info@modellwerkstatt-giesing.test',
    phone: '+49 89 99998123',
    categories: ['3d_printing', 'model_studio'],
  },
  {
    name: 'Laserschnitt Ehrenfeld',
    slug: 'laserschnitt-ehrenfeld',
    city: 'Cologne',
    website: 'https://www.laserschnitt-ehrenfeld.test',
    email: 'hallo@laserschnitt-ehrenfeld.test',
    phone: '+49 221 4710456',
    categories: ['laser_cutting'],
  },
];

export async function seedDevData(db) {
  // Hash first: hashing is async, and a better-sqlite3 transaction must not wait.
  const passwordHash = await hashPassword(SEED_PASSWORD);

  db.transaction(() => {
    const upsertUser = db.prepare(
      `INSERT INTO users (email, name, role, password_hash) VALUES (?, ?, ?, ?)
       ON CONFLICT (email) DO UPDATE SET name = excluded.name, role = excluded.role, password_hash = excluded.password_hash
       RETURNING id`,
    );
    const userIds = {};
    for (const user of SEED_USERS) {
      userIds[user.email] = upsertUser.get(user.email, user.name, user.role, passwordHash).id;
    }

    const upsertMaker = db.prepare(
      `INSERT INTO makers (owner_user_id, name, slug, description, city, public_email, listing_status,
                           scale_from, scale_to, typical_lead_time_days, offers_express, price_level,
                           languages, claimed_at)
       VALUES (@owner, @name, @slug, @description, @city, @email, 'claimed',
               @scaleFrom, @scaleTo, @leadTimeDays, @express, @priceLevel, @languages, datetime('now'))
       ON CONFLICT (slug) DO UPDATE SET owner_user_id = excluded.owner_user_id, name = excluded.name,
         description = excluded.description, city = excluded.city, public_email = excluded.public_email,
         listing_status = 'claimed', scale_from = excluded.scale_from, scale_to = excluded.scale_to,
         typical_lead_time_days = excluded.typical_lead_time_days, offers_express = excluded.offers_express,
         price_level = excluded.price_level, languages = excluded.languages, updated_at = datetime('now')
       RETURNING id`,
    );
    const addCategory = db.prepare('INSERT OR IGNORE INTO maker_categories (maker_id, category) VALUES (?, ?)');
    const addMaterial = db.prepare('INSERT OR IGNORE INTO maker_materials (maker_id, material) VALUES (?, ?)');
    // New makers get Pro free for 3 months (business.md); add the trial once.
    const addTrial = db.prepare(
      `INSERT INTO subscriptions (maker_id, billing_period, price_cents, status, current_period_start, current_period_end)
       SELECT ?, 'trial', 0, 'trialing', datetime('now'), datetime('now', '+3 months')
       WHERE NOT EXISTS (SELECT 1 FROM subscriptions WHERE maker_id = ?)`,
    );

    for (const maker of SEED_MAKERS) {
      const { id } = upsertMaker.get({ ...maker, owner: userIds[maker.ownerEmail], email: maker.ownerEmail });
      for (const category of maker.categories) addCategory.run(id, category);
      for (const material of maker.materials) addMaterial.run(id, material);
      addTrial.run(id, id);
    }

    const addUnclaimed = db.prepare(
      `INSERT INTO makers (name, slug, city, website, public_email, phone)
       VALUES (@name, @slug, @city, @website, @email, @phone)
       ON CONFLICT (slug) DO NOTHING RETURNING id`,
    );
    for (const { categories, ...listing } of SEED_UNCLAIMED) {
      const added = addUnclaimed.get(listing); // undefined = it already exists: leave it alone
      if (added) for (const category of categories) addCategory.run(added.id, category);
    }
  })();

  return { users: SEED_USERS.length, makers: SEED_MAKERS.length + SEED_UNCLAIMED.length };
}

export async function seedIfDevelopment(db) {
  if (env.isProduction) {
    console.log('Seed skipped: NODE_ENV is production.');
    return;
  }
  const result = await seedDevData(db);
  console.log(`Seeded ${result.users} test users and ${result.makers} maker listings (password: ${SEED_PASSWORD}).`);
}

// Run directly: npm run seed
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    await seedIfDevelopment(connectDatabase());
  } catch (error) {
    console.error('Seed failed:', error.message);
    process.exitCode = 1;
  } finally {
    closeDatabase();
  }
}
