/** @type {import('next').NextConfig} */
const nextConfig = {
  // The run store writes JSON to ./data at runtime. Nothing about this app is
  // serverless: it runs on one laptop, on one stage, once.
  reactStrictMode: false,
};

export default nextConfig;
