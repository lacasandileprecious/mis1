const express = require("express")
const session = require("express-session")
const bcrypt = require("bcrypt")
const Database = require("better-sqlite3")
const path = require("path")
const moment = require("moment")
const flash = require("connect-flash")
const { body, validationResult } = require("express-validator")

// Initialize Express app
const app = express()
const PORT = process.env.PORT || 3000

// Database setup
const db = new Database("autoglass_mis.db")

// Middleware
app.set("view engine", "ejs")
app.set("views", path.join(__dirname, "views"))
app.use(express.static(path.join(__dirname, "public")))
app.use(express.urlencoded({ extended: true }))
app.use(express.json())

// Session configuration
app.use(
  session({
    secret: "your-secret-key-here",
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false, maxAge: 24 * 60 * 60 * 1000 }, // 24 hours
  }),
)

app.use(flash())

// Global middleware for user and flash messages
app.use((req, res, next) => {
  res.locals.user = req.session.user || null
  res.locals.success_msg = req.flash("success_msg")
  res.locals.error_msg = req.flash("error_msg")
  res.locals.moment = moment
  next()
})

// Database initialization
function initializeDatabase() {
  // Create tables
  db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT UNIQUE NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT DEFAULT 'staff',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            is_active BOOLEAN DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS suppliers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            contact_person TEXT,
            phone TEXT,
            email TEXT,
            address TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS customers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            phone TEXT,
            email TEXT,
            address TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            description TEXT,
            price REAL NOT NULL,
            stock_quantity INTEGER DEFAULT 0,
            min_stock_level INTEGER DEFAULT 10,
            supplier_id INTEGER,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (supplier_id) REFERENCES suppliers (id)
        );

        CREATE TABLE IF NOT EXISTS sales (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            customer_id INTEGER,
            user_id INTEGER NOT NULL,
            total_amount REAL NOT NULL,
            payment_method TEXT NOT NULL,
            status TEXT DEFAULT 'completed',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (customer_id) REFERENCES customers (id),
            FOREIGN KEY (user_id) REFERENCES users (id)
        );

        CREATE TABLE IF NOT EXISTS sale_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sale_id INTEGER NOT NULL,
            product_id INTEGER NOT NULL,
            quantity INTEGER NOT NULL,
            unit_price REAL NOT NULL,
            total_price REAL NOT NULL,
            FOREIGN KEY (sale_id) REFERENCES sales (id),
            FOREIGN KEY (product_id) REFERENCES products (id)
        );

        CREATE TABLE IF NOT EXISTS purchase_orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            po_number TEXT UNIQUE NOT NULL,
            supplier_id INTEGER NOT NULL,
            user_id INTEGER NOT NULL,
            total_amount REAL NOT NULL,
            status TEXT DEFAULT 'pending',
            expected_delivery DATE,
            notes TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (supplier_id) REFERENCES suppliers (id),
            FOREIGN KEY (user_id) REFERENCES users (id)
        );

        CREATE TABLE IF NOT EXISTS purchase_order_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            purchase_order_id INTEGER NOT NULL,
            product_id INTEGER NOT NULL,
            quantity INTEGER NOT NULL,
            unit_price REAL NOT NULL,
            total_price REAL NOT NULL,
            FOREIGN KEY (purchase_order_id) REFERENCES purchase_orders (id),
            FOREIGN KEY (product_id) REFERENCES products (id)
        );
    `)

  // Create default admin user if not exists
  const adminExists = db.prepare("SELECT id FROM users WHERE username = ?").get("admin")
  if (!adminExists) {
    const hashedPassword = bcrypt.hashSync("admin123", 10)
    db.prepare(`
            INSERT INTO users (username, email, password_hash, role)
            VALUES (?, ?, ?, ?)
        `).run("admin", "admin@autoglass.com", hashedPassword, "admin")

    console.log("✅ Default admin user created: admin / admin123")
  }
}

// Authentication middleware
function requireAuth(req, res, next) {
  if (req.session.user) {
    next()
  } else {
    res.redirect("/login")
  }
}

function requireRole(role) {
  return (req, res, next) => {
    if (req.session.user && req.session.user.role === role) {
      next()
    } else {
      req.flash("error_msg", "Access denied. Insufficient permissions.")
      res.redirect("/dashboard")
    }
  }
}

// Routes
app.get("/", (req, res) => {
  if (req.session.user) {
    res.redirect("/dashboard")
  } else {
    res.redirect("/login")
  }
})

// Login routes
app.get("/login", (req, res) => {
  if (req.session.user) {
    return res.redirect("/dashboard")
  }
  res.render("login")
})

app.post(
  "/login",
  [
    body("username").notEmpty().withMessage("Username is required"),
    body("password").notEmpty().withMessage("Password is required"),
  ],
  (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) {
      return res.render("login", {
        error_msg: errors.array()[0].msg,
      })
    }

    const { username, password } = req.body
    const user = db.prepare("SELECT * FROM users WHERE username = ? AND is_active = 1").get(username)

    if (user && bcrypt.compareSync(password, user.password_hash)) {
      req.session.user = {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
      }
      res.redirect("/dashboard")
    } else {
      res.render("login", {
        error_msg: "Invalid username or password",
      })
    }
  },
)

app.get("/logout", (req, res) => {
  req.session.destroy()
  res.redirect("/login")
})

// Dashboard
app.get("/dashboard", requireAuth, (req, res) => {
  // Get statistics
  const totalProducts = db.prepare("SELECT COUNT(*) as count FROM products").get().count
  const lowStockItems = db
    .prepare("SELECT COUNT(*) as count FROM products WHERE stock_quantity <= min_stock_level")
    .get().count
  const todaySales = db.prepare('SELECT COUNT(*) as count FROM sales WHERE DATE(created_at) = DATE("now")').get().count
  const totalCustomers = db.prepare("SELECT COUNT(*) as count FROM customers").get().count

  // Recent sales
  const recentSales = db
    .prepare(`
        SELECT s.*, c.name as customer_name 
        FROM sales s 
        LEFT JOIN customers c ON s.customer_id = c.id 
        ORDER BY s.created_at DESC 
        LIMIT 5
    `)
    .all()

  res.render("dashboard", {
    totalProducts,
    lowStockItems,
    todaySales,
    totalCustomers,
    recentSales,
  })
})

// Inventory routes
app.get("/inventory", requireAuth, (req, res) => {
  const { search = "", category = "" } = req.query

  let query = `
        SELECT p.*, s.name as supplier_name 
        FROM products p 
        LEFT JOIN suppliers s ON p.supplier_id = s.id 
        WHERE 1=1
    `
  const params = []

  if (search) {
    query += " AND p.name LIKE ?"
    params.push(`%${search}%`)
  }

  if (category) {
    query += " AND p.category = ?"
    params.push(category)
  }

  query += " ORDER BY p.name"

  const products = db.prepare(query).all(...params)
  res.render("inventory", { products, search, category })
})

app.get("/inventory/add", requireAuth, (req, res) => {
  const suppliers = db.prepare("SELECT * FROM suppliers ORDER BY name").all()
  res.render("add_product", { suppliers })
})

app.post(
  "/inventory/add",
  requireAuth,
  [
    body("name").notEmpty().withMessage("Product name is required"),
    body("category").notEmpty().withMessage("Category is required"),
    body("price").isFloat({ min: 0 }).withMessage("Price must be a positive number"),
    body("stock_quantity").isInt({ min: 0 }).withMessage("Stock quantity must be a non-negative integer"),
    body("min_stock_level").isInt({ min: 0 }).withMessage("Minimum stock level must be a non-negative integer"),
  ],
  (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) {
      const suppliers = db.prepare("SELECT * FROM suppliers ORDER BY name").all()
      return res.render("add_product", {
        suppliers,
        error_msg: errors.array()[0].msg,
        formData: req.body,
      })
    }

    const { name, category, description, price, stock_quantity, min_stock_level, supplier_id } = req.body

    try {
      db.prepare(`
            INSERT INTO products (name, category, description, price, stock_quantity, min_stock_level, supplier_id)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
        name,
        category,
        description || "",
        Number.parseFloat(price),
        Number.parseInt(stock_quantity),
        Number.parseInt(min_stock_level),
        supplier_id || null,
      )

      req.flash("success_msg", "Product added successfully!")
      res.redirect("/inventory")
    } catch (error) {
      const suppliers = db.prepare("SELECT * FROM suppliers ORDER BY name").all()
      res.render("add_product", {
        suppliers,
        error_msg: "Error adding product: " + error.message,
        formData: req.body,
      })
    }
  },
)

// Sales routes
app.get("/sales", requireAuth, (req, res) => {
  const sales = db
    .prepare(`
        SELECT s.*, c.name as customer_name, u.username 
        FROM sales s 
        LEFT JOIN customers c ON s.customer_id = c.id 
        LEFT JOIN users u ON s.user_id = u.id 
        ORDER BY s.created_at DESC
    `)
    .all()

  res.render("sales", { sales })
})

app.get("/sales/new", requireAuth, (req, res) => {
  const products = db.prepare("SELECT * FROM products WHERE stock_quantity > 0 ORDER BY name").all()
  const customers = db.prepare("SELECT * FROM customers ORDER BY name").all()
  res.render("new_sale", { products, customers })
})

app.post("/sales/new", requireAuth, (req, res) => {
  const { customer_id, payment_method, product_ids, quantities } = req.body

  if (!product_ids || !quantities || product_ids.length !== quantities.length) {
    req.flash("error_msg", "Invalid sale data")
    return res.redirect("/sales/new")
  }

  const transaction = db.transaction(() => {
    // Create sale
    const saleResult = db
      .prepare(`
            INSERT INTO sales (customer_id, user_id, total_amount, payment_method)
            VALUES (?, ?, 0, ?)
        `)
      .run(customer_id || null, req.session.user.id, payment_method)

    const saleId = saleResult.lastInsertRowid
    let totalAmount = 0

    // Add sale items
    for (let i = 0; i < product_ids.length; i++) {
      const productId = Number.parseInt(product_ids[i])
      const quantity = Number.parseInt(quantities[i])

      if (quantity <= 0) continue

      const product = db.prepare("SELECT * FROM products WHERE id = ?").get(productId)
      if (!product || product.stock_quantity < quantity) {
        throw new Error(`Insufficient stock for ${product ? product.name : "product"}`)
      }

      const unitPrice = product.price
      const totalPrice = unitPrice * quantity
      totalAmount += totalPrice

      // Add sale item
      db.prepare(`
                INSERT INTO sale_items (sale_id, product_id, quantity, unit_price, total_price)
                VALUES (?, ?, ?, ?, ?)
            `).run(saleId, productId, quantity, unitPrice, totalPrice)

      // Update stock
      db.prepare("UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ?").run(quantity, productId)
    }

    // Update sale total
    db.prepare("UPDATE sales SET total_amount = ? WHERE id = ?").run(totalAmount, saleId)
  })

  try {
    transaction()
    req.flash("success_msg", "Sale completed successfully!")
    res.redirect("/sales")
  } catch (error) {
    req.flash("error_msg", "Error processing sale: " + error.message)
    res.redirect("/sales/new")
  }
})

// Customer routes
app.get("/customers", requireAuth, (req, res) => {
  const customers = db.prepare("SELECT * FROM customers ORDER BY name").all()
  res.render("customers", { customers })
})

app.get("/customers/add", requireAuth, (req, res) => {
  res.render("add_customer")
})

app.post(
  "/customers/add",
  requireAuth,
  [
    body("name").notEmpty().withMessage("Customer name is required"),
    body("email").optional().isEmail().withMessage("Invalid email format"),
  ],
  (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) {
      return res.render("add_customer", {
        error_msg: errors.array()[0].msg,
        formData: req.body,
      })
    }

    const { name, phone, email, address } = req.body

    try {
      db.prepare(`
            INSERT INTO customers (name, phone, email, address)
            VALUES (?, ?, ?, ?)
        `).run(name, phone || "", email || "", address || "")

      req.flash("success_msg", "Customer added successfully!")
      res.redirect("/customers")
    } catch (error) {
      res.render("add_customer", {
        error_msg: "Error adding customer: " + error.message,
        formData: req.body,
      })
    }
  },
)

// Supplier routes
app.get("/suppliers", requireAuth, (req, res) => {
  const suppliers = db.prepare("SELECT * FROM suppliers ORDER BY name").all()
  res.render("suppliers", { suppliers })
})

app.get("/suppliers/add", requireAuth, (req, res) => {
  res.render("add_supplier")
})

app.post(
  "/suppliers/add",
  requireAuth,
  [
    body("name").notEmpty().withMessage("Supplier name is required"),
    body("email").optional().isEmail().withMessage("Invalid email format"),
  ],
  (req, res) => {
    const errors = validationResult(req)
    if (!errors.isEmpty()) {
      return res.render("add_supplier", {
        error_msg: errors.array()[0].msg,
        formData: req.body,
      })
    }

    const { name, contact_person, phone, email, address } = req.body

    try {
      db.prepare(`
            INSERT INTO suppliers (name, contact_person, phone, email, address)
            VALUES (?, ?, ?, ?, ?)
        `).run(name, contact_person || "", phone || "", email || "", address || "")

      req.flash("success_msg", "Supplier added successfully!")
      res.redirect("/suppliers")
    } catch (error) {
      res.render("add_supplier", {
        error_msg: "Error adding supplier: " + error.message,
        formData: req.body,
      })
    }
  },
)

// Purchase Orders routes
app.get("/purchase-orders", requireAuth, (req, res) => {
  const orders = db
    .prepare(`
        SELECT po.*, s.name as supplier_name, u.username 
        FROM purchase_orders po 
        LEFT JOIN suppliers s ON po.supplier_id = s.id 
        LEFT JOIN users u ON po.user_id = u.id 
        ORDER BY po.created_at DESC
    `)
    .all()

  res.render("purchase_orders", { orders })
})

app.get("/purchase-orders/new", requireAuth, (req, res) => {
  const suppliers = db.prepare("SELECT * FROM suppliers ORDER BY name").all()
  const products = db.prepare("SELECT * FROM products ORDER BY name").all()
  res.render("new_purchase_order", { suppliers, products })
})

app.post("/purchase-orders/new", requireAuth, (req, res) => {
  const { supplier_id, expected_delivery, notes, product_ids, quantities, unit_prices } = req.body

  if (!product_ids || !quantities || !unit_prices) {
    req.flash("error_msg", "Invalid purchase order data")
    return res.redirect("/purchase-orders/new")
  }

  const transaction = db.transaction(() => {
    // Generate PO number
    const poCount = db.prepare("SELECT COUNT(*) as count FROM purchase_orders").get().count
    const poNumber = `PO-${String(poCount + 1).padStart(4, "0")}`

    // Create purchase order
    const poResult = db
      .prepare(`
            INSERT INTO purchase_orders (po_number, supplier_id, user_id, total_amount, expected_delivery, notes)
            VALUES (?, ?, ?, 0, ?, ?)
        `)
      .run(poNumber, supplier_id, req.session.user.id, expected_delivery || null, notes || "")

    const poId = poResult.lastInsertRowid
    let totalAmount = 0

    // Add PO items
    const productIdArray = Array.isArray(product_ids) ? product_ids : [product_ids]
    const quantityArray = Array.isArray(quantities) ? quantities : [quantities]
    const priceArray = Array.isArray(unit_prices) ? unit_prices : [unit_prices]

    for (let i = 0; i < productIdArray.length; i++) {
      const productId = Number.parseInt(productIdArray[i])
      const quantity = Number.parseInt(quantityArray[i])
      const unitPrice = Number.parseFloat(priceArray[i])

      if (quantity <= 0 || unitPrice <= 0) continue

      const totalPrice = unitPrice * quantity
      totalAmount += totalPrice

      db.prepare(`
                INSERT INTO purchase_order_items (purchase_order_id, product_id, quantity, unit_price, total_price)
                VALUES (?, ?, ?, ?, ?)
            `).run(poId, productId, quantity, unitPrice, totalPrice)
    }

    // Update PO total
    db.prepare("UPDATE purchase_orders SET total_amount = ? WHERE id = ?").run(totalAmount, poId)
  })

  try {
    transaction()
    req.flash("success_msg", "Purchase order created successfully!")
    res.redirect("/purchase-orders")
  } catch (error) {
    req.flash("error_msg", "Error creating purchase order: " + error.message)
    res.redirect("/purchase-orders/new")
  }
})

// Reports routes (Admin only)
app.get("/reports", requireAuth, requireRole("admin"), (req, res) => {
  // Sales statistics
  const today = moment().format("YYYY-MM-DD")
  const weekAgo = moment().subtract(7, "days").format("YYYY-MM-DD")
  const monthAgo = moment().subtract(30, "days").format("YYYY-MM-DD")

  const dailySales = db
    .prepare("SELECT COALESCE(SUM(total_amount), 0) as total FROM sales WHERE DATE(created_at) = ?")
    .get(today).total
  const weeklySales = db
    .prepare("SELECT COALESCE(SUM(total_amount), 0) as total FROM sales WHERE DATE(created_at) >= ?")
    .get(weekAgo).total
  const monthlySales = db
    .prepare("SELECT COALESCE(SUM(total_amount), 0) as total FROM sales WHERE DATE(created_at) >= ?")
    .get(monthAgo).total

  // Top selling products
  const topProducts = db
    .prepare(`
        SELECT p.name, SUM(si.quantity) as total_sold, SUM(si.total_price) as total_revenue
        FROM products p
        JOIN sale_items si ON p.id = si.product_id
        GROUP BY p.id, p.name
        ORDER BY total_sold DESC
        LIMIT 5
    `)
    .all()

  // Sales chart data (last 30 days)
  const salesChartData = db
    .prepare(`
        SELECT DATE(created_at) as date, SUM(total_amount) as total
        FROM sales
        WHERE DATE(created_at) >= ?
        GROUP BY DATE(created_at)
        ORDER BY date
    `)
    .all(monthAgo)

  res.render("reports", {
    dailySales,
    weeklySales,
    monthlySales,
    topProducts,
    salesChartData: JSON.stringify(salesChartData),
  })
})

// Export routes
const PDFDocument = require("pdfkit")
const ExcelJS = require("exceljs")

app.get("/export/sales-report", requireAuth, requireRole("admin"), async (req, res) => {
  const format = req.query.format || "pdf"
  const sales = db
    .prepare(`
        SELECT s.*, c.name as customer_name, u.username 
        FROM sales s 
        LEFT JOIN customers c ON s.customer_id = c.id 
        LEFT JOIN users u ON s.user_id = u.id 
        ORDER BY s.created_at DESC 
        LIMIT 100
    `)
    .all()

  if (format === "excel") {
    const workbook = new ExcelJS.Workbook()
    const worksheet = workbook.addWorksheet("Sales Report")

    worksheet.columns = [
      { header: "Sale ID", key: "id", width: 10 },
      { header: "Customer", key: "customer_name", width: 20 },
      { header: "Amount", key: "total_amount", width: 15 },
      { header: "Payment Method", key: "payment_method", width: 15 },
      { header: "Date", key: "created_at", width: 20 },
    ]

    sales.forEach((sale) => {
      worksheet.addRow({
        id: sale.id,
        customer_name: sale.customer_name || "Walk-in Customer",
        total_amount: sale.total_amount,
        payment_method: sale.payment_method,
        created_at: moment(sale.created_at).format("YYYY-MM-DD HH:mm"),
      })
    })

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
    res.setHeader("Content-Disposition", "attachment; filename=sales_report.xlsx")

    await workbook.xlsx.write(res)
    res.end()
  } else {
    // PDF format
    const doc = new PDFDocument()
    res.setHeader("Content-Type", "application/pdf")
    res.setHeader("Content-Disposition", "attachment; filename=sales_report.pdf")

    doc.pipe(res)

    doc.fontSize(20).text("Sales Report", 50, 50)
    doc.fontSize(12).text(`Generated on: ${moment().format("YYYY-MM-DD HH:mm")}`, 50, 80)

    let yPosition = 120
    doc.text("ID", 50, yPosition)
    doc.text("Customer", 100, yPosition)
    doc.text("Amount", 250, yPosition)
    doc.text("Payment", 350, yPosition)
    doc.text("Date", 450, yPosition)

    yPosition += 20

    sales.forEach((sale) => {
      if (yPosition > 700) {
        doc.addPage()
        yPosition = 50
      }

      doc.text(sale.id.toString(), 50, yPosition)
      doc.text(sale.customer_name || "Walk-in", 100, yPosition)
      doc.text(`$${sale.total_amount.toFixed(2)}`, 250, yPosition)
      doc.text(sale.payment_method, 350, yPosition)
      doc.text(moment(sale.created_at).format("YYYY-MM-DD"), 450, yPosition)

      yPosition += 20
    })

    doc.end()
  }
})

// Initialize database and start server
initializeDatabase()

// Sample data insertion
function insertSampleData() {
  const supplierExists = db.prepare("SELECT id FROM suppliers LIMIT 1").get()
  if (!supplierExists) {
    // Insert sample suppliers
    const suppliers = [
      ["Glass Pro Philippines", "Maria Santos", "02-8123-4567", "maria@glasspro.ph", "123 Glass St, Manila"],
      [
        "Metro Aluminum Supply",
        "Juan Dela Cruz",
        "02-8987-6543",
        "juan@metroaluminum.com",
        "456 Aluminum Ave, Quezon City",
      ],
      ["Auto Parts Central", "Lisa Rodriguez", "02-8555-1234", "lisa@autoparts.ph", "789 Parts Blvd, Makati"],
    ]

    suppliers.forEach((supplier) => {
      db.prepare("INSERT INTO suppliers (name, contact_person, phone, email, address) VALUES (?, ?, ?, ?, ?)").run(
        ...supplier,
      )
    })

    // Insert sample customers
    const customers = [
      ["John Doe", "09123456789", "john@email.com", "123 Customer St, Manila"],
      ["Jane Smith", "09987654321", "jane@email.com", "456 Client Ave, Quezon City"],
      ["Mike Johnson", "09555123456", "mike@email.com", "789 Buyer Blvd, Makati"],
    ]

    customers.forEach((customer) => {
      db.prepare("INSERT INTO customers (name, phone, email, address) VALUES (?, ?, ?, ?)").run(...customer)
    })

    // Insert sample products
    const products = [
      ["Windshield Glass - Toyota Camry", "glass", "High-quality windshield glass for Toyota Camry", 8500.0, 15, 10, 1],
      ["Side Mirror - Honda Civic", "accessories", "Side mirror replacement for Honda Civic", 2500.0, 8, 5, 3],
      ["Aluminum Frame - Standard", "aluminum", "Standard aluminum frame for various applications", 1200.0, 25, 10, 2],
      ["Rear Window - Ford Focus", "glass", "Rear window glass for Ford Focus", 6500.0, 3, 8, 1],
      ["Door Glass - Mitsubishi Montero", "glass", "Door glass for Mitsubishi Montero", 7000.0, 12, 5, 1],
    ]

    products.forEach((product) => {
      db.prepare(
        "INSERT INTO products (name, category, description, price, stock_quantity, min_stock_level, supplier_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
      ).run(...product)
    })

    console.log("✅ Sample data inserted successfully!")
  }
}

insertSampleData()

app.listen(PORT, () => {
  console.log("🚀 O. Castro Autoglass & Aluminum MIS Server Started!")
  console.log(`📊 Access the system at: http://localhost:${PORT}`)
  console.log("🔑 Default login: admin / admin123")
  console.log("\n✨ Features available:")
  console.log("  ✓ Node.js + Express backend")
  console.log("  ✓ SQLite database")
  console.log("  ✓ Dashboard with statistics")
  console.log("  ✓ Inventory management")
  console.log("  ✓ Sales tracking")
  console.log("  ✓ Purchase orders")
  console.log("  ✓ Customer & supplier management")
  console.log("  ✓ Reports with charts (Admin only)")
  console.log("  ✓ PDF/Excel export functionality")
  console.log("  ✓ Role-based access control")
})
