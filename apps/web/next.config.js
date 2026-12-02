/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  transpilePackages: ['@fffm/shared'],
};

module.exports = nextConfig;
