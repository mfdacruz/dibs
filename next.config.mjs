/** @type {import('next').NextConfig} */
const nextConfig = {
  // Keep native/server-only deps out of the bundler; they run only in Node routes.
  serverExternalPackages: ["pg", "@aws-sdk/dsql-signer"],
};

export default nextConfig;
