/*
====================================================
 VAULTX BANKING MANAGEMENT SYSTEM
 File: app.js
 Main Application Controller

 Architecture:
 - Module Pattern
 - Repository Pattern
 - Observer Pattern
 - Service Layer
 - Role-Based Navigation
====================================================
*/

window.VaultXApp = (() => {

    "use strict";

    // ==============================================
    // 1. MODULE REFERENCES
    // ==============================================

    const Auth = window.VaultXAuth;
    const Repository = window.VaultXRepository;
    const Services = window.VaultXServices;
    const Events = window.VaultXEvents;
    const Clock = window.VaultXClock;

    const state = {
        initialized: false,
        loading: false,
        activePage: "dashboard",
        unsubscribeClock: null
    };

    // ==============================================
    // 2. DOM HELPERS
    // ==============================================

    const $ = selector => document.querySelector(selector);

    function escapeHTML(value) {

        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");

    }

    function money(value) {

        return "PKR " + Number(value || 0).toLocaleString(
            "en-PK",
            { maximumFractionDigits: 2 }
        );

    }

    function formatDate(value) {

        if (!value) return "—";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return escapeHTML(value);
        }

        return date.toLocaleDateString("en-PK", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });

    }

    function formatStatus(status) {

        const value = String(status || "unknown");

        let type = "pending";

        if (
            ["active", "completed", "approved", "verified", "success"]
                .includes(value.toLowerCase())
        ) {
            type = "success";
        }

        if (
            ["rejected", "failed", "blocked", "inactive", "frozen"]
                .includes(value.toLowerCase())
        ) {
            type = "danger";
        }

        return `
            <span class="status ${type}">
                ${escapeHTML(value.replace(/_/g, " "))}
            </span>
        `;

    }

    function notify(message, type = "info") {

        const element = $("#login-error");

        if (element && !Auth.isAuthenticated()) {

            element.textContent = message;

            element.style.color =
                type === "error" ? "#dc2626" :
                type === "success" ? "#13835f" :
                "#64748b";

        }

        console.log(`[VAULTX ${type.toUpperCase()}] ${message}`);

    }

    function getUser() {
        return Auth.getCurrentUser();
    }

    function getData(name) {

        const map = {
            customers: () => Services.customer.getAll(),
            accounts: () => Services.account.getAll(),
            transactions: () => Services.transaction.getAll(),
            beneficiaries: () => Services.beneficiary.getAll(),
            approvals: () => Services.approval.getAll(),
            loans: () => Services.loan.getAll(),
            notifications: () => Services.notification.getAll(),
            scheduled_transfers: () =>
                Services.scheduledTransfer.getAll(),
            audit_log: () => Services.audit.getAll()
        };

        if (map[name]) {
            return map[name]();
        }

        const collectionMap = {
            fraud_rules: "fraudRules",
            products: "products",
            disputes: "disputes"
        };

        return Repository.getCollection(
            name,
            collectionMap[name] || name
        );

    }

    // ==============================================
    // 3. ROLE-BASED NAVIGATION
    // ==============================================

    const navigation = {

        admin: [
            ["dashboard", "▦", "Dashboard"],
            ["customers", "♙", "Customers"],
            ["accounts", "▣", "Accounts"],
            ["transactions", "⇄", "Transactions"],
            ["approvals", "✓", "Approvals"],
            ["fraud", "⚠", "Fraud Monitoring"],
            ["loans", "▤", "Loans"],
            ["disputes", "◈", "Disputes"],
            ["beneficiaries", "♧", "Beneficiaries"],
            ["scheduled_transfers", "◷", "Scheduled Transfers"],
            ["products", "◇", "Banking Products"],
            ["notifications", "♧", "Notifications"],
            ["audit", "▤", "Audit Logs"]
        ],

        employee: [
            ["dashboard", "▦", "Dashboard"],
            ["customers", "♙", "Customers"],
            ["accounts", "▣", "Accounts"],
            ["transactions", "⇄", "Transactions"],
            ["beneficiaries", "♧", "Beneficiaries"],
            ["disputes", "◈", "Disputes"],
            ["notifications", "♧", "Notifications"]
        ],

        teller: [
            ["dashboard", "▦", "Dashboard"],
            ["customers", "♙", "Customers"],
            ["accounts", "▣", "Accounts"],
            ["transactions", "⇄", "Transactions"]
        ],

        manager: [
            ["dashboard", "▦", "Dashboard"],
            ["customers", "♙", "Customers"],
            ["accounts", "▣", "Accounts"],
            ["transactions", "⇄", "Transactions"],
            ["approvals", "✓", "Approvals"],
            ["loans", "▤", "Loans"],
            ["disputes", "◈", "Disputes"],
            ["fraud", "⚠", "Fraud Monitoring"]
        ],

        customer: [
            ["dashboard", "▦", "Dashboard"],
            ["accounts", "▣", "My Accounts"],
            ["transactions", "⇄", "My Transactions"],
            ["beneficiaries", "♧", "Beneficiaries"],
            ["scheduled_transfers", "◷", "Scheduled Transfers"],
            ["loans", "▤", "My Loans"],
            ["disputes", "◈", "My Disputes"],
            ["notifications", "♧", "Notifications"]
        ],

        auditor: [
            ["dashboard", "▦", "Dashboard"],
            ["customers", "♙", "Customers"],
            ["accounts", "▣", "Accounts"],
            ["transactions", "⇄", "Transactions"],
            ["approvals", "✓", "Approvals"],
            ["fraud", "⚠", "Fraud Monitoring"],
            ["loans", "▤", "Loans"],
            ["disputes", "◈", "Disputes"],
            ["audit", "▤", "Audit Logs"]
        ]

    };

    function getNavigation() {

        const user = getUser();

        if (!user) return [];

        return navigation[user.role] || navigation.customer;

    }

    function renderNavigation() {

        const container = $("#sidebar-menu");

        if (!container) return;

        container.innerHTML = getNavigation().map(item => {

            const [id, icon, label] = item;

            return `
                <div
                    class="nav-item ${state.activePage === id ? "active" : ""}"
                    data-page="${id}"
                    role="button"
                    tabindex="0"
                >
                    <span>${icon}</span>
                    <span>${label}</span>
                </div>
            `;

        }).join("");

    }

    // ==============================================
    // 4. APPLICATION LAYOUT
    // ==============================================

    function renderLayout() {

        const user = getUser();

        const loginPage = $("#login-page");
        const appContainer = $("#app-container");

        if (!loginPage || !appContainer) return;

        if (!user) {

            loginPage.style.display = "flex";

            appContainer.style.display = "none";

            appContainer.classList.add("hidden");

            return;

        }

        loginPage.style.display = "none";

        appContainer.classList.remove("hidden");

        appContainer.style.display = "flex";

        const name = user.name || user.username || "User";

        if ($("#user-name")) {
            $("#user-name").textContent = name;
        }

        if ($("#user-role")) {
            $("#user-role").textContent = user.role;
        }

        if ($("#user-avatar")) {
            $("#user-avatar").textContent =
                name.charAt(0).toUpperCase();
        }

        renderNavigation();

        renderPage(state.activePage);

    }

    // ==============================================
    // 5. DASHBOARD STATISTICS
    // ==============================================

    function renderStat(label, value, description) {

        return `
            <div class="stat-card">

                <div class="stat-label">
                    ${escapeHTML(label)}
                </div>

                <h2>${escapeHTML(value)}</h2>

                <div class="stat-description">
                    ${escapeHTML(description)}
                </div>

            </div>
        `;

    }

    function getRecentTransactions() {

        let transactions = getData("transactions");

        const user = getUser();

        if (user.role === "customer") {

            transactions = transactions.filter(
                item => item.customerId === user.customerId
            );

        }

        return transactions.slice(-5).reverse();

    }

    function renderTransactionTable(transactions) {

        if (!transactions.length) {
            return `<p>No transactions available.</p>`;
        }

        return `
            <div class="table-container">

                <table>

                    <thead>
                        <tr>
                            <th>Reference</th>
                            <th>Type</th>
                            <th>Account</th>
                            <th>Amount</th>
                            <th>Status</th>
                            <th>Date</th>
                        </tr>
                    </thead>

                    <tbody>

                        ${transactions.map(item => `

                            <tr>
                                <td>${escapeHTML(item.reference || item.id)}</td>
                                <td>${escapeHTML(item.type)}</td>
                                <td>${escapeHTML(item.accountId)}</td>
                                <td>${money(item.amount)}</td>
                                <td>${formatStatus(item.status)}</td>
                                <td>${formatDate(item.createdAt)}</td>
                            </tr>

                        `).join("")}

                    </tbody>

                </table>

            </div>
        `;

    }

    function renderDashboard() {

        const user = getUser();

        const allAccounts = getData("accounts");
        const allCustomers = getData("customers");
        const allTransactions = getData("transactions");
        const allApprovals = getData("approvals");
        const allLoans = getData("loans");

        let accounts = allAccounts;
        let customers = allCustomers;
        let transactions = allTransactions;
        let approvals = allApprovals;
        let loans = allLoans;

        if (user.role === "customer") {

            accounts = allAccounts.filter(
                item => item.customerId === user.customerId
            );

            customers = allCustomers.filter(
                item => item.id === user.customerId
            );

            transactions = allTransactions.filter(
                item => item.customerId === user.customerId
            );

            loans = allLoans.filter(
                item => item.customerId === user.customerId
            );

            approvals = [];

        }

        const totalBalance = accounts.reduce(
            (sum, item) => sum + Number(item.balance || 0),
            0
        );

        const pendingApprovals = approvals.filter(
            item => item.status === "pending"
        ).length;

        const completedTransactions = transactions.filter(
            item => item.status === "completed"
        ).length;

        let stats = "";

        if (user.role === "customer") {

            stats += renderStat(
                "My Accounts",
                accounts.length,
                "Registered accounts"
            );

            stats += renderStat(
                "Available Balance",
                money(totalBalance),
                "Combined account balance"
            );

            stats += renderStat(
                "Transactions",
                transactions.length,
                "Total recorded transactions"
            );

            stats += renderStat(
                "My Loans",
                loans.length,
                "Loan applications"
            );

        } else {

            stats += renderStat(
                "Total Customers",
                allCustomers.length,
                "Registered banking customers"
            );

            stats += renderStat(
                "Total Accounts",
                allAccounts.length,
                "Bank accounts"
            );

            stats += renderStat(
                "Total Deposits",
                money(allAccounts.reduce(
                    (sum, item) =>
                        sum + Number(item.balance || 0), 0
                )),
                "Combined account balances"
            );

            stats += renderStat(
                "Pending Approvals",
                pendingApprovals,
                "Awaiting review"
            );

        }

        const recent = getRecentTransactions();

        return `

            <div class="welcome-section">

                <h1>Welcome back, ${escapeHTML(
                    user.name || user.username
                )}</h1>

                <p>
                    Here is your VAULTX banking overview.
                </p>

            </div>

            <div class="stats-grid">
                ${stats}
            </div>

            <div class="content-panel">

                <div class="panel-header">

                    <h3>Recent Transactions</h3>

                    <button
                        class="action-btn"
                        data-page="transactions"
                    >
                        View All
                    </button>

                </div>

                ${renderTransactionTable(recent)}

            </div>

            <div class="content-panel">

                <div class="panel-header">
                    <h3>Account Overview</h3>
                </div>

                ${renderAccountTable(accounts.slice(0, 6))}

            </div>

        `;

    }

    // ==============================================
    // 6. ACCOUNT TABLE
    // ==============================================

    function renderAccountTable(accounts) {

        if (!accounts.length) {
            return "<p>No accounts found.</p>";
        }

        return `

            <div class="table-container">

                <table>

                    <thead>
                        <tr>
                            <th>Account Number</th>
                            <th>Customer ID</th>
                            <th>Type</th>
                            <th>Balance</th>
                            <th>Branch</th>
                            <th>Status</th>
                        </tr>
                    </thead>

                    <tbody>

                        ${accounts.map(account => `

                            <tr>
                                <td>${escapeHTML(account.accountNumber)}</td>
                                <td>${escapeHTML(account.customerId)}</td>
                                <td>${escapeHTML(account.accountType)}</td>
                                <td>${money(account.balance)}</td>
                                <td>${escapeHTML(account.branch)}</td>
                                <td>${formatStatus(account.status)}</td>
                            </tr>

                        `).join("")}

                    </tbody>

                </table>

            </div>

        `;

    }

    // ==============================================
    // 7. GENERIC DATA TABLE
    // ==============================================

    const pageConfigurations = {

        customers: {
            title: "Customer Management",
            subtitle: "Manage registered banking customers",
            columns: [
                ["id", "Customer ID"],
                ["name", "Customer Name"],
                ["cnic", "CNIC"],
                ["phone", "Phone"],
                ["email", "Email"],
                ["kycStatus", "KYC"],
                ["customerStatus", "Status"]
            ]
        },

        transactions: {
            title: "Transactions",
            subtitle: "View banking transaction records",
            columns: [
                ["id", "Transaction ID"],
                ["reference", "Reference"],
                ["type", "Type"],
                ["accountId", "Account"],
                ["amount", "Amount"],
                ["status", "Status"],
                ["createdAt", "Date"]
            ]
        },

        approvals: {
            title: "Approval Management",
            subtitle: "Review pending banking requests",
            columns: [
                ["id", "Approval ID"],
                ["transactionId", "Transaction"],
                ["requestedBy", "Requested By"],
                ["amount", "Amount"],
                ["reason", "Reason"],
                ["status", "Status"],
                ["createdAt", "Date"]
            ]
        },

        loans: {
            title: "Loan Management",
            subtitle: "Review and monitor loan applications",
            columns: [
                ["id", "Loan ID"],
                ["customerId", "Customer"],
                ["loanType", "Loan Type"],
                ["requestedAmount", "Requested Amount"],
                ["interestRate", "Interest Rate"],
                ["tenureMonths", "Tenure"],
                ["status", "Status"]
            ]
        },

        disputes: {
            title: "Dispute Management",
            subtitle: "Monitor customer disputes",
            columns: [
                ["id", "Dispute ID"],
                ["customerId", "Customer"],
                ["category", "Category"],
                ["subject", "Subject"],
                ["disputedAmount", "Amount"],
                ["priority", "Priority"],
                ["status", "Status"]
            ]
        },

        beneficiaries: {
            title: "Beneficiary Management",
            subtitle: "Manage registered beneficiaries",
            columns: [
                ["beneficiaryId", "Beneficiary ID"],
                ["customerId", "Customer"],
                ["beneficiaryName", "Name"],
                ["beneficiaryAccountNumber", "Account Number"],
                ["bankName", "Bank"],
                ["status", "Status"]
            ]
        },

        scheduled_transfers: {
            title: "Scheduled Transfers",
            subtitle: "Monitor future banking transfers",
            columns: [
                ["id", "Transfer ID"],
                ["customerId", "Customer"],
                ["fromAccountId", "Source Account"],
                ["beneficiaryId", "Beneficiary"],
                ["amount", "Amount"],
                ["scheduledDate", "Scheduled Date"],
                ["status", "Status"]
            ]
        },

        notifications: {
            title: "Notifications",
            subtitle: "Banking alerts and customer notifications",
            columns: [
                ["id", "Notification ID"],
                ["userId", "User"],
                ["title", "Title"],
                ["message", "Message"],
                ["type", "Type"],
                ["read", "Read"],
                ["createdAt", "Date"]
            ]
        },

        audit: {
            title: "Audit Logs",
            subtitle: "Track system activities and changes",
            columns: [
                ["id", "Log ID"],
                ["userId", "User"],
                ["action", "Action"],
                ["entityType", "Entity"],
                ["description", "Description"],
                ["result", "Result"],
                ["timestamp", "Timestamp"]
            ]
        },

        products: {
            title: "Banking Products",
            subtitle: "Available banking products and services",
            columns: [
                ["id", "Product ID"],
                ["name", "Product Name"],
                ["type", "Type"],
                ["minimumBalance", "Minimum Balance"],
                ["annualInterestRate", "Interest Rate"],
                ["status", "Status"]
            ]
        }

    };

    function renderGenericTable(page) {

        const config = pageConfigurations[page];

        let records = getData(
            page === "audit" ? "audit_log" : page
        );

        const user = getUser();

        if (user.role === "customer") {

            if (page === "transactions") {
                records = records.filter(
                    item => item.customerId === user.customerId
                );
            }

            if (page === "loans" || page === "disputes") {
                records = records.filter(
                    item => item.customerId === user.customerId
                );
            }

            if (page === "beneficiaries") {
                records = records.filter(
                    item => item.customerId === user.customerId
                );
            }

            if (page === "scheduled_transfers") {
                records = records.filter(
                    item => item.customerId === user.customerId
                );
            }

            if (page === "notifications") {

                const userRecord = Repository.findById(
                    "users",
                    user.id
                );

                records = records.filter(
                    item => item.userId === user.id
                );

            }

        }

        if (user.role === "employee" && page === "disputes") {
            // Employees can review dispute records.
        }

        if (!records.length) {

            return `
                <div class="content-panel">
                    <p>No records available in this section.</p>
                </div>
            `;

        }

        const headers = config.columns.map(
            column => `<th>${escapeHTML(column[1])}</th>`
        ).join("");

        const rows = records.map(record => {

            const cells = config.columns.map(([key]) => {

                let value = record[key];

                if (key === "amount" ||
                    key === "balance" ||
                    key === "requestedAmount" ||
                    key === "disputedAmount") {

                    value = money(value);

                } else if (
                    key.toLowerCase().includes("date") ||
                    key === "timestamp"
                ) {

                    value = formatDate(value);

                } else if (key === "status" ||
                           key === "customerStatus" ||
                           key === "kycStatus") {

                    return `<td>${formatStatus(value)}</td>`;

                } else if (key === "read") {

                    value = value ? "Yes" : "No";

                }

                return `<td>${escapeHTML(value ?? "—")}</td>`;

            }).join("");

            return `<tr>${cells}</tr>`;

        }).join("");

        return `

            <div class="content-panel">

                <div class="panel-header">

                    <h3>${escapeHTML(config.title)}</h3>

                    <span>
                        ${records.length} Records
                    </span>

                </div>

                <div class="table-container">

                    <table>

                        <thead>
                            <tr>${headers}</tr>
                        </thead>

                        <tbody>
                            ${rows}
                        </tbody>

                    </table>

                </div>

            </div>

        `;

    }

    // ==============================================
    // 8. FRAUD MONITORING
    // ==============================================

    function renderFraud() {

        const rules = getData("fraud_rules");

        return `

            <div class="content-panel">

                <div class="panel-header">
                    <h3>Fraud Detection Rules</h3>
                    <span>${rules.length} Rules</span>
                </div>

                <div class="table-container">

                    <table>

                        <thead>
                            <tr>
                                <th>Rule ID</th>
                                <th>Rule Name</th>
                                <th>Description</th>
                                <th>Threshold</th>
                                <th>Severity</th>
                                <th>Enabled</th>
                            </tr>
                        </thead>

                        <tbody>

                            ${rules.map(rule => `

                                <tr>

                                    <td>${escapeHTML(rule.id)}</td>

                                    <td>${escapeHTML(rule.name)}</td>

                                    <td>${escapeHTML(rule.description)}</td>

                                    <td>${rule.threshold !== undefined
                                        ? money(rule.threshold)
                                        : "—"}</td>

                                    <td>${formatStatus(rule.severity)}</td>

                                    <td>${rule.enabled ? "Yes" : "No"}</td>

                                </tr>

                            `).join("")}

                        </tbody>

                    </table>

                </div>

            </div>

        `;

    }

    // ==============================================
    // 9. PAGE RENDERING
    // ==============================================

    function renderPage(page) {

        const content = $("#dashboard-content");

        if (!content) return;

        const user = getUser();

        if (!user) return;

        const allowedPages = getNavigation().map(
            item => item[0]
        );

        if (!allowedPages.includes(page)) {
            page = "dashboard";
        }

        state.activePage = page;

        const config = pageConfigurations[page];

        const titles = {
            dashboard: "Dashboard",
            accounts: "Accounts",
            fraud: "Fraud Monitoring"
        };

        const title = config
            ? config.title
            : titles[page] || "Dashboard";

        if ($("#page-title")) {
            $("#page-title").textContent = title;
        }

        if ($("#page-subtitle")) {
            $("#page-subtitle").textContent =
                config
                    ? config.subtitle
                    : "VAULTX Banking Management System";
        }

        let html = "";

        if (page === "dashboard") {

            html = renderDashboard();

        } else if (page === "accounts") {

            let accounts = getData("accounts");

            if (user.role === "customer") {

                accounts = accounts.filter(
                    item => item.customerId === user.customerId
                );

            }

            html = `
                <div class="welcome-section">
                    <h1>Account Management</h1>
                    <p>Account information and balances.</p>
                </div>

                <div class="content-panel">
                    ${renderAccountTable(accounts)}
                </div>
            `;

        } else if (page === "fraud") {

            html = renderFraud();

        } else {

            html = renderGenericTable(page);

        }

        content.innerHTML = html;

        renderNavigation();

    }

    // ==============================================
    // 10. LOGIN
    // ==============================================

    async function handleLogin(event) {

        event.preventDefault();

        const username = $("#username");
        const password = $("#password");
        const portal = $("#portal");
        const button = $("#login-btn");

        if (!username || !password) {
            notify("Login fields not found.", "error");
            return;
        }

        if (button) {
            button.disabled = true;
            button.textContent = "Signing in...";
        }

        try {

            const result = await Auth.login(
                username.value.trim(),
                password.value
            );

            if (!result || !result.success) {
                throw new Error(
                    result?.message || "Login failed."
                );
            }

            const user = Auth.getCurrentUser();

            if (
                portal &&
                portal.value &&
                portal.value !== user.role
            ) {

                Auth.logout();

                throw new Error(
                    "Please select the correct portal for this account."
                );

            }

            state.activePage = "dashboard";

            event.target.reset();

            renderLayout();

            notify("Welcome to VAULTX.", "success");

            Events.publish("app.login.success", {
                user
            });

        } catch (error) {

            notify(
                error.message || "Login failed.",
                "error"
            );

        } finally {

            if (button) {
                button.disabled = false;
                button.textContent = "Sign In";
            }

        }

    }

    // ==============================================
    // 11. LOGOUT
    // ==============================================

    function logout() {

        Auth.logout();

        state.activePage = "dashboard";

        renderLayout();

        notify("Successfully logged out.", "success");

        Events.publish("app.logout", {});

    }

    // ==============================================
    // 12. SIMULATION CLOCK
    // ==============================================

    function updateClock() {

        const element = $("#demo-time");

        if (!element) return;

        element.textContent = new Date(
            Clock.now()
        ).toLocaleString("en-PK", {
            dateStyle: "medium",
            timeStyle: "medium"
        });

    }

    function initializeClock() {

        updateClock();

        if (state.unsubscribeClock) {
            state.unsubscribeClock();
        }

        state.unsubscribeClock = Clock.subscribe(
            updateClock
        );

        const button = $("#advance-clock-btn");

        if (button) {

            button.addEventListener("click", () => {

                try {

                    if (Clock.getStatus().mode === "real") {

                        Clock.startSimulation(
                            new Date()
                        );

                    }

                    Clock.advance(24, "hours");

                    updateClock();

                    notify(
                        "Simulation advanced by 24 hours.",
                        "success"
                    );

                } catch (error) {

                    notify(error.message, "error");

                }

            });

        }

    }

    // ==============================================
    // 13. APPLICATION EVENTS
    // ==============================================

    function initializeEvents() {

        Events.subscribe(
            "transaction.completed",
            event => {

                const data = event.payload || {};

                notify(
                    data.message || "Transaction completed.",
                    "success"
                );

                if (state.activePage === "transactions") {
                    renderPage("transactions");
                }

            }
        );

        Events.subscribe(
            "fraud.detected",
            () => {

                notify(
                    "Suspicious activity detected.",
                    "error"
                );

            }
        );

        Events.subscribe(
            "notification.created",
            () => {

                notify(
                    "A new notification has arrived.",
                    "info"
                );

            }
        );

    }

    // ==============================================
    // 14. EVENT BINDING
    // ==============================================

    function bindEvents() {

        const loginForm = $("#login-form");

        if (loginForm) {

            loginForm.addEventListener(
                "submit",
                handleLogin
            );

        }

        const logoutButton = $("#logout-btn");

        if (logoutButton) {

            logoutButton.addEventListener(
                "click",
                logout
            );

        }

        const sidebar = $("#sidebar-menu");

        if (sidebar) {

            sidebar.addEventListener("click", event => {

                const item = event.target.closest(
                    "[data-page]"
                );

                if (!item) return;

                renderPage(item.dataset.page);

            });

            sidebar.addEventListener("keydown", event => {

                if (
                    event.key !== "Enter" &&
                    event.key !== " "
                ) {
                    return;
                }

                const item = event.target.closest(
                    "[data-page]"
                );

                if (item) {
                    event.preventDefault();
                    renderPage(item.dataset.page);
                }

            });

        }

        const dashboard = $("#dashboard-content");

        if (dashboard) {

            dashboard.addEventListener("click", event => {

                const button = event.target.closest(
                    "[data-page]"
                );

                if (button) {
                    renderPage(button.dataset.page);
                }

            });

        }

        const notificationButton = $("#notification-btn");

        if (notificationButton) {

            notificationButton.addEventListener(
                "click",
                () => {

                    if (!Auth.isAuthenticated()) return;

                    renderPage("notifications");

                }
            );

        }

    }

    // ==============================================
    // 15. INITIALIZATION
    // ==============================================

    async function init() {

        if (state.initialized || state.loading) return;

        state.loading = true;

        try {

            const requiredModules = [
                Auth,
                Repository,
                Services,
                Events,
                Clock
            ];

            if (requiredModules.some(module => !module)) {

                throw new Error(
                    "One or more required VAULTX modules are missing."
                );

            }

            await Repository.loadAll();

            bindEvents();

            initializeEvents();

            initializeClock();

            renderLayout();

            state.initialized = true;

            console.log(
                "VAULTX Banking Management System initialized."
            );

        } catch (error) {

            console.error(
                "VAULTX initialization failed:",
                error
            );

            notify(
                "Application error: " + error.message,
                "error"
            );

        } finally {

            state.loading = false;

        }

    }

    // ==============================================
    // 16. PUBLIC INTERFACE
    // ==============================================

    return Object.freeze({

        init,

        render: renderLayout,

        renderPage,

        refresh: renderLayout,

        logout,

        getState: () => ({

            initialized: state.initialized,

            loading: state.loading,

            activePage: state.activePage,

            authenticated: Auth.isAuthenticated(),

            user: Auth.getCurrentUser()

        })

    });

})();


// ==============================================
// APPLICATION STARTUP
// ==============================================

if (document.readyState === "loading") {

    document.addEventListener(
        "DOMContentLoaded",
        window.VaultXApp.init,
        { once: true }
    );

} else {

    window.VaultXApp.init();

}

