// Regenera src/assets/third-party-licenses.json (npm run licenses): compila en memoria, sin
// escribir dist/, y el complemento de build-aux/licenses.ts guarda el inventario del bundle.
import { build } from 'vite'

process.env.AEDILES_LICENSES = 'update'
await build({ logLevel: 'warn', build: { write: false } })
