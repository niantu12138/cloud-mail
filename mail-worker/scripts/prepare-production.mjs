// Render a local file only. No Wrangler commands, network calls or overwrites.
import { readFileSync, writeFileSync } from 'node:fs';

const template = new URL('../wrangler.production.toml.example', import.meta.url);
const output = new URL('../wrangler.production.toml', import.meta.url);
const formats = {
  ACCOUNT_ID: /^[a-f0-9]{32}$/i,
  D1_NAME: /^[a-z0-9_-]+$/i,
  D1_ID: /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i,
  KV_ID: /^[a-f0-9]{32}$/i,
  CUSTOM_DOMAIN: /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i,
};

let config = readFileSync(template, 'utf8');
for (const [key, pattern] of Object.entries(formats)) {
  const value = process.env[`MAIL_${key}`];
  if (!value || !pattern.test(value)) throw new Error(`Missing or invalid MAIL_${key}`);
  config = config.replaceAll(`__${key}__`, value);
}
if (/__[A-Z0-9_]+__/.test(config)) throw new Error('Unresolved configuration placeholder');
writeFileSync(output, config, { flag: 'wx', mode: 0o600 });
console.log('Created local wrangler.production.toml. No deployment performed.');
