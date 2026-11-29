// GENERATED from the web app's menu (erp_frontend src/components/navigation/Sidebar.tsx). Do not edit by hand:
// run  node scripts/sync-web-menu.js <path to erp_frontend>
import type { MenuItem } from './access';

export const WEB_MENU: MenuItem[] = [
  {
    "label": "Client companies",
    "href": "/practice",
    "codes": [
      "multi_company"
    ]
  },
  {
    "label": "Dashboard",
    "href": "/dashboard",
    "codes": []
  },
  {
    "label": "Training & Help",
    "href": "/help/training",
    "codes": []
  },
  {
    "label": "Sales",
    "codes": [
      "crm",
      "pos",
      "sales",
      "accounting",
      "finance",
      "crm_sales_pro"
    ],
    "children": [
      {
        "label": "Customers",
        "href": "/crm/customers",
        "codes": [
          "crm",
          "sales",
          "accounting",
          "finance",
          "crm_sales_pro"
        ]
      },
      {
        "label": "Leads",
        "href": "/crm/leads",
        "codes": [
          "crm_sales_pro",
          "crm"
        ]
      },
      {
        "label": "Sales Intelligence",
        "href": "/crm/sales-intelligence",
        "codes": [
          "crm_sales_pro",
          "crm"
        ]
      },
      {
        "label": "Customer Statement",
        "href": "/crm/statement",
        "codes": [
          "crm",
          "sales",
          "accounting",
          "finance",
          "crm_sales_pro"
        ]
      },
      {
        "label": "Sales Orders",
        "href": "/operations/sales-orders",
        "codes": [
          "crm",
          "sales",
          "accounting",
          "finance",
          "crm_sales_pro"
        ]
      },
      {
        "label": "Invoices",
        "href": "/operations/invoices",
        "codes": [
          "crm",
          "sales",
          "accounting",
          "finance",
          "crm_sales_pro"
        ]
      },
      {
        "label": "Quotations",
        "href": "/operations/quotations",
        "codes": [
          "crm",
          "sales",
          "accounting",
          "finance",
          "crm_sales_pro"
        ]
      },
      {
        "label": "Delivery Notes",
        "href": "/operations/delivery-notes",
        "codes": [
          "crm",
          "sales",
          "accounting",
          "finance",
          "crm_sales_pro"
        ]
      },
      {
        "label": "POS (Point of Sale)",
        "href": "/pos",
        "codes": [
          "pos"
        ]
      },
      {
        "label": "Branch Performance",
        "href": "/branch-performance",
        "codes": [
          "pos",
          "crm",
          "sales",
          "accounting",
          "finance",
          "crm_sales_pro"
        ]
      }
    ]
  },
  {
    "label": "Purchasing",
    "codes": [
      "supply_chain",
      "procurement_pro",
      "advanced_inventory"
    ],
    "children": [
      {
        "label": "Suppliers",
        "href": "/supply-chain/suppliers",
        "perm": "supply_chain.view_suppliers"
      },
      {
        "label": "Requisitions",
        "href": "/supply-chain/requisitions",
        "codes": [
          "procurement_pro"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Purchase Orders",
        "href": "/supply-chain/purchase-orders",
        "roleGate": "accountant"
      },
      {
        "label": "Goods Receipt",
        "href": "/supply-chain/goods-receipt",
        "roleGate": "accountant",
        "perm": "supply_chain.receive_goods"
      },
      {
        "label": "Three-Way Match",
        "href": "/supply-chain/three-way-match",
        "codes": [
          "procurement_pro"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Supplier Evaluation",
        "href": "/supply-chain/supplier-evaluation",
        "codes": [
          "procurement_pro"
        ],
        "perm": "supply_chain.view_suppliers"
      },
      {
        "label": "Forecast",
        "href": "/supply-chain/forecast",
        "perm": "supply_chain.view_forecasts"
      },
      {
        "label": "Inventory Intelligence",
        "href": "/supply-chain/inventory-intelligence",
        "perm": "supply_chain.view_inventory"
      },
      {
        "label": "Procurement Intelligence",
        "href": "/supply-chain/procurement-intelligence",
        "codes": [
          "procurement_pro"
        ],
        "perm": "supply_chain.view_purchase_orders"
      },
      {
        "label": "Purchase Requirements",
        "href": "/supply-chain/purchase-requirements",
        "codes": [
          "procurement_pro"
        ],
        "perm": "supply_chain.view_purchase_orders"
      },
      {
        "label": "Production Issues",
        "href": "/supply-chain/production",
        "codes": [
          "manufacturing"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Stock Transfers",
        "href": "/supply-chain/stock-transfers",
        "roleGate": "accountant"
      }
    ]
  },
  {
    "label": "Manufacturing",
    "codes": [
      "manufacturing"
    ],
    "children": [
      {
        "label": "Work Orders",
        "href": "/manufacturing/work-orders",
        "roleGate": "accountant"
      },
      {
        "label": "Production Planner",
        "href": "/manufacturing/planner",
        "roleGate": "accountant"
      },
      {
        "label": "Recipes (Bill of Materials)",
        "href": "/manufacturing/bom",
        "roleGate": "accountant"
      },
      {
        "label": "Work Centers & Routings",
        "href": "/manufacturing/work-centers",
        "roleGate": "accountant"
      },
      {
        "label": "MRP",
        "href": "/manufacturing/mrp",
        "roleGate": "accountant"
      },
      {
        "label": "AI Intelligence",
        "href": "/manufacturing/intelligence",
        "roleGate": "accountant"
      },
      {
        "label": "Machines & Maintenance",
        "href": "/manufacturing/intelligence?tab=machines",
        "roleGate": "accountant"
      }
    ]
  },
  {
    "label": "Inventory",
    "codes": [
      "inventory",
      "supply_chain",
      "pos"
    ],
    "children": [
      {
        "label": "Products",
        "href": "/inventory/products"
      },
      {
        "label": "Stock Levels",
        "href": "/inventory/stock"
      },
      {
        "label": "Warehouses",
        "href": "/supply-chain/warehouses",
        "perm": "supply_chain.view_warehouses"
      },
      {
        "label": "Stock Count",
        "href": "/supply-chain/stock-count",
        "roleGate": "accountant"
      },
      {
        "label": "Categories",
        "href": "/inventory/categories"
      },
      {
        "label": "Expiry Tracking",
        "href": "/inventory/expiry",
        "codes": [
          "advanced_inventory"
        ]
      },
      {
        "label": "Serial Numbers",
        "href": "/inventory/serials",
        "codes": [
          "advanced_inventory"
        ]
      },
      {
        "label": "Shelves",
        "href": "/inventory/shelves"
      },
      {
        "label": "Wastage Notes",
        "href": "/inventory/wastage",
        "roleGate": "accountant"
      }
    ]
  },
  {
    "label": "Accounting",
    "codes": [
      "accounting",
      "finance",
      "advanced_accounting",
      "tax"
    ],
    "children": [
      {
        "label": "Journal Entries",
        "href": "/accounting/journal-entries",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Payments",
        "href": "/accounting/payments",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Expense Claims",
        "href": "/accounting/expense-claims",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ]
      },
      {
        "label": "Chart of Accounts",
        "href": "/accounting/accounts",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Opening Balances",
        "href": "/accounting/opening-balances",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Petty Cash",
        "href": "/accounting/petty-cash",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Wallets",
        "href": "/accounting/wallets",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Documents Hub",
        "href": "/accounting/documents",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Posting Center",
        "href": "/accounting/posting-center",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Tax Centre",
        "href": "/accounting/tax",
        "codes": [
          "tax",
          "finance",
          "accounting"
        ],
        "roleGate": "accountant"
      }
    ]
  },
  {
    "label": "Treasury",
    "codes": [
      "accounting",
      "finance",
      "advanced_accounting",
      "treasury"
    ],
    "children": [
      {
        "label": "Cash Position",
        "href": "/accounting/cash-position",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Payment Runs",
        "href": "/accounting/payment-runs",
        "codes": [
          "treasury"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Cheque Register",
        "href": "/accounting/cheques",
        "codes": [
          "treasury"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "13-Week Forecast",
        "href": "/accounting/cash-forecast",
        "codes": [
          "treasury"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Debt & Facilities",
        "href": "/accounting/debt",
        "codes": [
          "treasury"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Foreign Exchange",
        "href": "/accounting/fx-exposure",
        "codes": [
          "treasury"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Bank Reconciliation",
        "href": "/accounting/bank-reconciliation",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Reconciliation Assistant",
        "href": "/accounting/reconciliation-assistant",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Collections",
        "href": "/accounting/collections",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ],
        "roleGate": "accountant"
      }
    ]
  },
  {
    "label": "Financial Management",
    "codes": [
      "accounting",
      "finance",
      "advanced_accounting",
      "financial_management"
    ],
    "children": [
      {
        "label": "Month-End Close",
        "href": "/accounting/close",
        "codes": [
          "financial_management"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Period Lock & Checklist",
        "href": "/accounting/period-lock",
        "codes": [
          "financial_management"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Accruals & Prepayments",
        "href": "/accounting/accruals",
        "codes": [
          "financial_management"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Variance Review",
        "href": "/accounting/variance-review",
        "codes": [
          "financial_management"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Management Pack",
        "href": "/accounting/management-pack",
        "codes": [
          "financial_management"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Journal Controls",
        "href": "/accounting/journal-controls",
        "codes": [
          "financial_management"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Budget vs Actual",
        "href": "/accounting/budget",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Budget Analysis",
        "href": "/accounting/budget-analysis",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Controls & Exceptions",
        "href": "/accounting/controls",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ],
        "adminOnly": true
      },
      {
        "label": "Compliance",
        "href": "/accounting/compliance",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ],
        "adminOnly": true
      }
    ]
  },
  {
    "label": "Costing",
    "codes": [
      "costing"
    ],
    "children": [
      {
        "label": "Cost Centres",
        "href": "/accounting/cost-centres",
        "codes": [
          "costing"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Standard Costs",
        "href": "/accounting/standard-costs",
        "codes": [
          "costing"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Job Costing",
        "href": "/accounting/job-costing",
        "codes": [
          "costing"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Profit After Costs",
        "href": "/accounting/profit-after-costs",
        "codes": [
          "costing"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Stock Valuation",
        "href": "/accounting/stock-valuation",
        "codes": [
          "costing"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Costs & Cash",
        "href": "/accounting/costs-and-cash",
        "codes": [
          "costing"
        ],
        "roleGate": "accountant"
      }
    ]
  },
  {
    "label": "Finance Reports & Analysis",
    "codes": [
      "accounting",
      "finance",
      "advanced_accounting"
    ],
    "children": [
      {
        "label": "Financial Reports",
        "href": "/accounting/reports",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Ageing Reports",
        "href": "/accounting/ageing",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Analytics",
        "href": "/accounting/analytics",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Financial Analysis",
        "href": "/accounting/financial-analysis",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Forecast & What-if",
        "href": "/accounting/forecast",
        "codes": [
          "accounting",
          "finance",
          "advanced_accounting"
        ],
        "roleGate": "accountant"
      }
    ]
  },
  {
    "label": "People (HR)",
    "codes": [
      "hr",
      "human_resources",
      "payroll",
      "hr_self_service"
    ],
    "children": [
      {
        "label": "Dashboard",
        "href": "/hr/dashboard",
        "codes": [
          "hr",
          "human_resources",
          "payroll"
        ]
      },
      {
        "label": "Employees",
        "href": "/hr/employees",
        "codes": [
          "hr",
          "human_resources",
          "payroll"
        ],
        "perm": "hr.view_employees"
      },
      {
        "label": "Payroll Runs",
        "href": "/hr/payroll",
        "codes": [
          "payroll"
        ],
        "roleGate": "payrollManager"
      },
      {
        "label": "Approvals",
        "href": "/hr/approvals",
        "codes": [
          "payroll"
        ],
        "roleGate": "payrollManager"
      },
      {
        "label": "Workforce Intelligence",
        "href": "/hr/workforce-intelligence",
        "codes": [
          "hr",
          "human_resources",
          "payroll"
        ],
        "roleGate": "payrollManager"
      },
      {
        "label": "Compliance",
        "href": "/hr/compliance",
        "codes": [
          "hr",
          "human_resources",
          "payroll"
        ],
        "roleGate": "hrAdmin"
      },
      {
        "label": "Payments",
        "href": "/hr/payments",
        "codes": [
          "payroll"
        ],
        "roleGate": "payrollManager"
      },
      {
        "label": "Reports",
        "href": "/hr/reports",
        "codes": [
          "hr",
          "human_resources",
          "payroll"
        ],
        "roleGate": "hrAdmin"
      },
      {
        "label": "Attendance",
        "href": "/hr/attendance",
        "codes": [
          "hr",
          "human_resources",
          "payroll"
        ],
        "perm": "hr.view_attendance"
      },
      {
        "label": "Timesheets",
        "href": "/hr/timesheets",
        "codes": [
          "hr",
          "human_resources",
          "payroll"
        ],
        "roleGate": "hrAdmin"
      },
      {
        "label": "Overtime",
        "href": "/hr/overtime",
        "codes": [
          "hr",
          "human_resources",
          "payroll"
        ],
        "roleGate": "hrAdmin"
      },
      {
        "label": "Contract Management",
        "href": "/hr/contracts",
        "codes": [
          "hr",
          "human_resources",
          "payroll"
        ],
        "roleGate": "hrAdmin"
      },
      {
        "label": "Leave",
        "href": "/hr/leave",
        "codes": [
          "hr",
          "human_resources",
          "payroll"
        ],
        "roleGate": "hrAdmin"
      },
      {
        "label": "Benefits & Deductions",
        "href": "/hr/benefits",
        "codes": [
          "payroll"
        ],
        "roleGate": "hrAdmin"
      },
      {
        "label": "Gratuity",
        "href": "/hr/gratuity",
        "codes": [
          "payroll"
        ],
        "roleGate": "hrAdminOrPayrollManager"
      },
      {
        "label": "Loans & Advances",
        "href": "/hr/loans",
        "codes": [
          "payroll"
        ],
        "roleGate": "payrollManager"
      },
      {
        "label": "Leave Calendar",
        "href": "/hr/leave-calendar",
        "codes": [
          "hr",
          "human_resources",
          "payroll"
        ],
        "roleGate": "hrAdmin"
      },
      {
        "label": "Goals & Appraisals",
        "href": "/hr/performance",
        "codes": [
          "hr",
          "human_resources",
          "payroll"
        ],
        "roleGate": "hrAdmin"
      },
      {
        "label": "Employee Requests",
        "href": "/hr/requests",
        "codes": [
          "hr",
          "human_resources",
          "payroll"
        ],
        "roleGate": "hrAdmin"
      },
      {
        "label": "Notices & Policies",
        "href": "/hr/notices",
        "codes": [
          "hr",
          "human_resources",
          "payroll"
        ],
        "roleGate": "hrAdmin"
      },
      {
        "label": "Payslip Templates",
        "href": "/hr/payslip-templates",
        "codes": [
          "payroll"
        ],
        "roleGate": "hrAdmin"
      },
      {
        "label": "Self-Service",
        "href": "/hr/self-service",
        "codes": [
          "hr",
          "human_resources",
          "payroll",
          "hr_self_service"
        ]
      },
      {
        "label": "Statutory Reports",
        "href": "/hr/statutory",
        "codes": [
          "payroll"
        ],
        "roleGate": "hrAdmin"
      },
      {
        "label": "Lekisa Staff",
        "href": "/hr/markethub-staff",
        "codes": [
          "hr",
          "human_resources",
          "payroll"
        ],
        "adminOnly": true
      }
    ]
  },
  {
    "label": "Fixed Assets",
    "codes": [
      "fixed_assets",
      "maintenance_management"
    ],
    "children": [
      {
        "label": "Asset Register",
        "href": "/fixed-assets/register",
        "codes": [
          "fixed_assets"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Depreciation",
        "href": "/fixed-assets/depreciation",
        "codes": [
          "fixed_assets"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Maintenance",
        "href": "/fixed-assets/maintenance",
        "codes": [
          "fixed_assets",
          "maintenance_management"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Transfers",
        "href": "/fixed-assets/transfers",
        "codes": [
          "fixed_assets"
        ],
        "roleGate": "accountant"
      },
      {
        "label": "Categories",
        "href": "/fixed-assets/categories",
        "codes": [
          "fixed_assets"
        ],
        "roleGate": "accountant"
      }
    ]
  },
  {
    "label": "Tax Hub",
    "codes": [
      "tax",
      "accounting",
      "finance"
    ],
    "children": [
      {
        "label": "Overview",
        "href": "/tax"
      },
      {
        "label": "Tax Rates",
        "href": "/tax/rates",
        "roleGate": "accountant"
      },
      {
        "label": "Tax Setup",
        "href": "/tax/setup",
        "adminOnly": true
      },
      {
        "label": "Tax Calendar",
        "href": "/tax/calendar"
      },
      {
        "label": "Tax Reports",
        "href": "/tax/reports",
        "roleGate": "accountant"
      },
      {
        "label": "ZRA Smart Invoice",
        "href": "/tax/smart-invoice",
        "roleGate": "accountant"
      }
    ]
  },
  {
    "label": "Projects",
    "href": "/business-suite/projects",
    "codes": [
      "project_operations",
      "business_suite"
    ]
  },
  {
    "label": "Project Intelligence",
    "href": "/business-suite/project-intelligence",
    "codes": [
      "project_operations",
      "business_suite"
    ]
  },
  {
    "label": "Service Tickets",
    "href": "/business-suite/service-tickets",
    "codes": [
      "project_operations",
      "business_suite",
      "field_service",
      "customer_service"
    ]
  },
  {
    "label": "Support Insights",
    "href": "/business-suite/support-insights",
    "codes": [
      "project_operations",
      "business_suite",
      "field_service",
      "customer_service"
    ]
  },
  {
    "label": "Setup & Import",
    "codes": [],
    "children": [
      {
        "label": "Data Import",
        "href": "/setup/import",
        "adminOnly": true
      },
      {
        "label": "Migration Studio",
        "href": "/setup/migration-studio",
        "adminOnly": true
      }
    ]
  },
  {
    "label": "Settings",
    "codes": [],
    "children": [
      {
        "label": "Company Setup",
        "href": "/settings/general",
        "adminOnly": true
      },
      {
        "label": "Branches",
        "href": "/settings/branches",
        "adminOnly": true
      },
      {
        "label": "POS Terminals",
        "href": "/settings/terminals",
        "codes": [
          "pos"
        ],
        "adminOnly": true
      },
      {
        "label": "Billing",
        "href": "/settings/billing"
      },
      {
        "label": "Accountants",
        "href": "/settings/accountants",
        "adminOnly": true
      },
      {
        "label": "Company Email",
        "href": "/settings/email",
        "adminOnly": true
      },
      {
        "label": "My Email",
        "href": "/settings/my-email"
      },
      {
        "label": "Integrations",
        "href": "/settings/integrations",
        "adminOnly": true
      },
      {
        "label": "AI centre",
        "href": "/settings/ai-centre"
      },
      {
        "label": "Business rules",
        "href": "/settings/business-rules",
        "adminOnly": true
      },
      {
        "label": "Workflow assistant",
        "href": "/settings/workflow-assistant",
        "adminOnly": true
      },
      {
        "label": "Staff & Access",
        "href": "/settings/users",
        "adminOnly": true
      },
      {
        "label": "Roles & Permissions",
        "href": "/settings/roles",
        "adminOnly": true
      }
    ]
  }
];

export const PLATFORM_MENU: MenuItem = {
  "label": "Platform Admin",
  "codes": [],
  "children": [
    {
      "label": "Overview",
      "href": "/platform-admin?tab=overview"
    },
    {
      "label": "Tenants",
      "href": "/platform-admin?tab=tenants"
    },
    {
      "label": "Registrations",
      "href": "/platform-admin?tab=registrations"
    },
    {
      "label": "Subscriptions",
      "href": "/platform-admin/subscriptions"
    },
    {
      "label": "Subscribe & discounts",
      "href": "/platform-admin?tab=subscribe"
    },
    {
      "label": "Quotations",
      "href": "/platform-admin?tab=quotations"
    },
    {
      "label": "Revenue",
      "href": "/platform-admin?tab=revenue"
    },
    {
      "label": "Wallets",
      "href": "/platform-admin?tab=wallets"
    },
    {
      "label": "Audit Logs",
      "href": "/platform-admin?tab=audit"
    },
    {
      "label": "Support",
      "href": "/platform-admin?tab=support"
    },
    {
      "label": "Integrations",
      "href": "/platform-admin?tab=integrations"
    },
    {
      "label": "Announcements",
      "href": "/platform-admin?tab=announcements"
    },
    {
      "label": "API Keys",
      "href": "/platform-admin?tab=apikeys"
    },
    {
      "label": "Staff Access",
      "href": "/platform-admin?tab=access"
    },
    {
      "label": "System Health",
      "href": "/platform-admin?tab=health"
    },
    {
      "label": "Staff Permissions",
      "href": "/platform-admin?tab=staff"
    }
  ]
};
