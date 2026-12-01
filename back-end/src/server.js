import express from 'express'
import cors from 'cors'
import authRoutes from './routes/authRoutes.js'
import fileRoutes from './routes/fileRoutes.js'
import authMiddleware from './middleware/authMiddleware.js'
import { assertKeyConfigured } from './fileCrypto.js'

// Files are encrypted before they go to Walrus; refuse to start without a key.
assertKeyConfigured()

const app = express()
const PORT = process.env.PORT || 5000

// Middleware
app.use(express.urlencoded({ extended: true }))
app.use(express.json())
// CORS_ORIGIN: comma-separated list of allowed front-end origins (e.g. https://blockplus.vercel.app).
// Unset = allow any origin (fine locally, where the Vite proxy is used anyway).
const origins = (process.env.CORS_ORIGIN || '').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean)
app.use(cors({ origin: origins.length ? origins : true }))

// Routes - APENAS API
app.use('/auth', authRoutes)
app.use('/file', authMiddleware, fileRoutes)

// Health check (opcional, útil para monitoramento)
app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'API is running' })
})

// 404 handler para endpoints que não existem
app.use((req, res) => {
  res.status(404).json({ 
    error: 'Not found',
  })
})

// Start server
app.listen(PORT, () => {
    console.log(`API Server running on port: ${PORT}`)
})