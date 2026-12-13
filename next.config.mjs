/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config) => {
    // Optional deps of WalletConnect/MetaMask SDK that are never used in the browser build.
    config.externals.push("pino-pretty", "lokijs", "encoding");
    config.resolve.fallback = { ...config.resolve.fallback, "@react-native-async-storage/async-storage": false };
    return config;
  },
};

export default nextConfig;
