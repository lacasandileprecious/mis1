const { spawn } = require("child_process")
const path = require("path")

console.log("🚀 Starting O. Castro Autoglass & Aluminum MIS...")
console.log("📦 Installing dependencies...")

// Install dependencies
const install = spawn("npm", ["install"], { stdio: "inherit" })

install.on("close", (code) => {
  if (code !== 0) {
    console.error("❌ Failed to install dependencies")
    process.exit(1)
  }

  console.log("✅ Dependencies installed successfully!")
  console.log("🔧 Starting the server...")

  // Start the server
  const server = spawn("node", ["server.js"], { stdio: "inherit" })

  server.on("close", (code) => {
    console.log(`Server exited with code ${code}`)
  })
})
