import type { Config } from 'tailwindcss';
const config: Config = { content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'], theme: { extend: { colors: { navy: 'var(--color-navy)', gold: 'var(--color-gold)', mist: 'var(--color-mist)' }, boxShadow: { soft: '0 12px 35px rgba(20,43,67,.08)' } } }, plugins: [] };
export default config;
