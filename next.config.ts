import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // Default do Next 16 é 1MB — muito apertado para o upload de CSV
      // de até 2MB (FormData com File tem overhead de boundary). Usamos 5MB
      // para folga; o limite real de 2MB do CSV continua sendo enforced na
      // própria action via `file.size > 2 * 1024 * 1024`, retornando
      // IMPORT_FILE_TOO_LARGE conforme spec.
      bodySizeLimit: "5mb",
    },
  },
};

export default nextConfig;
