/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config) => {
    // Optional deps of WalletConnect/MetaMask SDK that are never used in the browser build.
    config.externals.push("pino-pretty", "lokijs", "encoding");
    // ggwave's emscripten build only touches fs/path under Node; the browser build never calls them.
    config.resolve.fallback = { ...config.resolve.fallback, "@react-native-async-storage/async-storage": false, fs: false, path: false };
    return config;
  },
};

export default nextConfig;
