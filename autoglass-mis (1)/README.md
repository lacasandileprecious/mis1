# O. Castro Autoglass & Aluminum MIS

A comprehensive Management Information System built with Node.js and Express for O. Castro Autoglass & Aluminum business operations.

## 🚀 Features

- **Dashboard**: Real-time business statistics and recent sales overview
- **Inventory Management**: Track products, stock levels, and low stock alerts
- **Sales Management**: Process sales transactions and track payment methods
- **Customer Management**: Maintain customer database with contact information
- **Supplier Management**: Manage supplier relationships and contact details
- **Purchase Orders**: Create and track purchase orders with suppliers
- **Reports & Analytics**: Generate sales reports with charts (Admin only)
- **Export Functionality**: Export reports to PDF and Excel formats
- **Role-Based Access**: Different access levels for Admin, Staff, and Cashier
- **Responsive Design**: Works on desktop and mobile devices

## 🛠️ Technology Stack

- **Backend**: Node.js with Express.js
- **Database**: SQLite with better-sqlite3
- **Templating**: EJS (Embedded JavaScript)
- **Authentication**: bcrypt for password hashing, express-session
- **Charts**: Chart.js for data visualization
- **PDF Generation**: PDFKit
- **Excel Export**: ExcelJS
- **Styling**: Custom CSS with responsive design

## 📋 Prerequisites

- Node.js (version 14 or higher)
- npm (Node Package Manager)

## 🔧 Installation

1. **Clone or download the project files**

2. **Install dependencies:**
   \`\`\`bash
   npm install
   \`\`\`

3. **Start the application:**
   \`\`\`bash
   npm start
   \`\`\`

   Or for development with auto-restart:
   \`\`\`bash
   npm run dev
   \`\`\`

4. **Access the system:**
   - Open your browser and go to: `http://localhost:3000`
   - Default login credentials:
     - Username: `admin`
     - Password: `admin123`

## 📊 Default Data

The system comes pre-loaded with sample data including:
- Default admin user
- Sample suppliers (Glass Pro Philippines, Metro Aluminum Supply, Auto Parts Central)
- Sample customers
- Sample products (windshields, mirrors, aluminum frames, etc.)

## 🔐 User Roles

- **Admin**: Full access to all features including reports and user management
- **Staff**: Access to inventory, sales, customers, and suppliers
- **Cashier**: Limited access focused on sales transactions

## 📁 Project Structure

\`\`\`
├── server.js              # Main application server
├── package.json           # Dependencies and scripts
├── views/                 # EJS templates
│   ├── layout.ejs         # Base layout template
│   ├── login.ejs          # Login page
│   ├── dashboard.ejs      # Dashboard
│   ├── inventory.ejs      # Inventory listing
│   ├── add_product.ejs    # Add product form
│   ├── sales.ejs          # Sales history
│   ├── customers.ejs      # Customer listing
│   ├── suppliers.ejs      # Supplier listing
│   ├── purchase_orders.ejs # Purchase orders
│   └── reports.ejs        # Reports and analytics
├── public/                # Static files (CSS, JS, images)
├── autoglass_mis.db       # SQLite database (created automatically)
└── README.md              # This file
\`\`\`

## 🔄 Database Schema

The system uses SQLite with the following main tables:
- `users` - System users with role-based access
- `products` - Product inventory with stock tracking
- `customers` - Customer information
- `suppliers` - Supplier details
- `sales` - Sales transactions
- `sale_items` - Individual items in each sale
- `purchase_orders` - Purchase orders to suppliers
- `purchase_order_items` - Items in each purchase order

## 📈 Reports & Analytics

Admin users can access:
- Daily, weekly, and monthly sales summaries
- Sales trend charts over the last 30 days
- Top-selling products analysis
- PDF and Excel export functionality
- Low stock alerts and inventory reports

## 🔧 Customization

The system is designed to be easily customizable:
- Modify the database schema in `server.js`
- Update the UI by editing EJS templates in the `views/` folder
- Add new routes and functionality in `server.js`
- Customize styling in the CSS section of `views/layout.ejs`

## 🚀 Deployment

For production deployment:

1. Set environment variables:
   \`\`\`bash
   export NODE_ENV=production
   export PORT=3000
   \`\`\`

2. Use a process manager like PM2:
   \`\`\`bash
   npm install -g pm2
   pm2 start server.js --name "autoglass-mis"
   \`\`\`

3. Set up a reverse proxy with Nginx for better performance

## 🆘 Support

For technical support or questions about the system:
- Check the console logs for error messages
- Ensure all dependencies are properly installed
- Verify that port 3000 is available
- Check file permissions for database creation

## 📝 License

This project is licensed under the MIT License - see the package.json file for details.

---

**O. Castro Autoglass & Aluminum Management Information System**
*Streamlining business operations with modern technology*
