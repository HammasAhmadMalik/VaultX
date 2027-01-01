/*
 * VAULTX Banking Management System
 * File: services.js
 *
 * Main business logic and service layer.
 * This is a frontend-only educational demonstration.
 */

window.VaultXServices = (function () {
    "use strict";

    // -----------------------------------------
    // 1. DEPENDENCY CHECK
    // -----------------------------------------

    const Repository = window.VaultXRepository;
    const Events = window.VaultXEvents;
    const Clock = window.VaultXClock;
    const Patterns = window.VaultXPatterns;

    if (!Repository) {
        throw new Error("VaultXRepository is required.");
    }

    // -----------------------------------------
    // 2. GENERAL HELPER FUNCTIONS
    // -----------------------------------------

    const collectionKeys = {
        users: "users",
        customers: "customers",
        accounts: "accounts",
        products: "products",
        limits: "limits",
        ledger_entries: "ledgerEntries",
        transactions: "transactions",
        beneficiaries: "beneficiaries",
        scheduled_transfers: "scheduledTransfers",
        approvals: "approvals",
        fraud_rules: "fraudRules",
        disputes: "disputes",
        loans: "loans",
        notifications: "notifications",
        audit_log: "auditLogs"
    };

    let idCounter = 1;

    function generateId(prefix) {
        const uniquePart =
            Date.now().toString(36) +
            (idCounter++).toString(36);

        return prefix + "-" + uniquePart.toUpperCase();
    }

    function getNow() {
        return Clock ? Clock.timestamp() : new Date().toISOString();
    }

    function getCollection(name) {
        const key = collectionKeys[name] || name;

        return Repository.getCollection(name, key);
    }

    function saveCollection(name, items) {
        const key = collectionKeys[name] || name;

        return Repository.saveCollection(name, items, key);
    }

    function findRecord(name, id) {
        return getCollection(name).find(function (item) {
            return item.id === id;
        }) || null;
    }

    function publish(eventName, payload) {
        if (Events) {
            return Events.publish(eventName, payload || {});
        }

        return null;
    }

    function requireValue(value, message) {
        if (
            value === undefined ||
            value === null ||
            value === ""
        ) {
            throw new Error(message);
        }
    }

    function requirePositiveAmount(amount) {
        const value = Number(amount);

        if (!Number.isFinite(value) || value <= 0) {
            throw new Error("Amount must be greater than zero.");
        }

        return value;
    }

    function writeAudit(action, details) {
        const logs = getCollection("audit_log");

        const entry = {
            id: generateId("AL"),
            action: action,
            details: details || {},
            createdAt: getNow()
        };

        logs.push(entry);
        saveCollection("audit_log", logs);

        publish("audit.created", entry);

        return entry;
    }

    // -----------------------------------------
    // 3. CUSTOMER SERVICE
    // -----------------------------------------

    const customerService = {

        getAll: function () {
            return getCollection("customers");
        },

        getById: function (customerId) {
            return findRecord("customers", customerId);
        },

        create: function (customerData) {
            requireValue(customerData, "Customer information is required.");

            const customers = getCollection("customers");

            const customer = Object.assign({}, customerData, {
                id: customerData.id || generateId("C"),
                status: customerData.status || "active",
                createdAt: customerData.createdAt || getNow()
            });

            if (customers.some(function (item) {
                return item.id === customer.id;
            })) {
                throw new Error("Customer ID already exists.");
            }

            customers.push(customer);
            saveCollection("customers", customers);

            writeAudit("CUSTOMER_CREATED", {
                customerId: customer.id
            });

            publish("customer.created", customer);

            return customer;
        },

        update: function (customerId, changes) {
            const customers = getCollection("customers");

            const index = customers.findIndex(function (item) {
                return item.id === customerId;
            });

            if (index === -1) {
                throw new Error("Customer not found.");
            }

            customers[index] = Object.assign(
                {},
                customers[index],
                changes,
                {
                    id: customerId,
                    updatedAt: getNow()
                }
            );

            saveCollection("customers", customers);

            publish("customer.updated", customers[index]);

            return customers[index];
        }
    };

    // -----------------------------------------
    // 4. ACCOUNT SERVICE
    // -----------------------------------------

    const accountService = {

        getAll: function () {
            return getCollection("accounts");
        },

        getById: function (accountId) {
            return findRecord("accounts", accountId);
        },

        getCustomerAccounts: function (customerId) {
            return getCollection("accounts").filter(function (account) {
                return account.customerId === customerId;
            });
        },

        create: function (accountData) {
            requireValue(accountData, "Account information is required.");
            requireValue(accountData.customerId, "Customer ID is required.");

            const customer = customerService.getById(
                accountData.customerId
            );

            if (!customer) {
                throw new Error("Customer does not exist.");
            }

            const accounts = getCollection("accounts");

            let account;

            if (
                Patterns &&
                Patterns.AccountFactory
            ) {
                account = Patterns.AccountFactory.createAccount(
                    accountData
                );
            } else {
                account = Object.assign({}, accountData);
            }

            account.id = accountData.id || generateId("A");
            account.customerId = accountData.customerId;
            account.balance = Number(accountData.balance || 0);
            account.availableBalance = Number(
                accountData.availableBalance !== undefined
                    ? accountData.availableBalance
                    : account.balance
            );
            account.status = accountData.status || "active";
            account.createdAt = getNow();

            if (accounts.some(function (item) {
                return item.id === account.id;
            })) {
                throw new Error("Account ID already exists.");
            }

            accounts.push(account);
            saveCollection("accounts", accounts);

            writeAudit("ACCOUNT_CREATED", {
                accountId: account.id,
                customerId: account.customerId
            });

            publish("account.created", account);

            return account;
        }
    };

    // -----------------------------------------
    // 5. TRANSACTION SERVICE
    // -----------------------------------------

    function validateTransaction(account, amount, type) {
        if (!account) {
            throw new Error("Account not found.");
        }

        if (account.status !== "active") {
            throw new Error("Account is not active.");
        }

        if (amount <= 0 || !Number.isFinite(amount)) {
            throw new Error("Invalid transaction amount.");
        }

        if (
            (type === "withdrawal" || type === "transfer") &&
            Number(account.availableBalance) < amount
        ) {
            throw new Error("Insufficient available balance.");
        }
    }

    function createLedgerEntry(
        transaction,
        accountId,
        entryType,
        amount
    ) {
        const entries = getCollection("ledger_entries");

        const entry = {
            id: generateId("LE"),
            transactionId: transaction.id,
            accountId: accountId,
            type: entryType,
            amount: amount,
            currency: transaction.currency || "PKR",
            description: transaction.description || "",
            createdAt: getNow()
        };

        entries.push(entry);
        saveCollection("ledger_entries", entries);

        return entry;
    }

    function saveTransaction(transaction) {
        const transactions = getCollection("transactions");
        transactions.push(transaction);
        saveCollection("transactions", transactions);
    }

    const transactionService = {

        getAll: function () {
            return getCollection("transactions");
        },

        getById: function (transactionId) {
            return findRecord("transactions", transactionId);
        },

        getAccountTransactions: function (accountId) {
            return getCollection("transactions").filter(function (item) {
                return (
                    item.accountId === accountId ||
                    item.fromAccountId === accountId ||
                    item.toAccountId === accountId
                );
            });
        },

        deposit: function (accountId, amount, description) {
            amount = requirePositiveAmount(amount);

            const accounts = getCollection("accounts");

            const index = accounts.findIndex(function (item) {
                return item.id === accountId;
            });

            if (index === -1) {
                throw new Error("Account not found.");
            }

            const account = accounts[index];

            validateTransaction(account, amount, "deposit");

            const transaction = {
                id: generateId("T"),
                type: "deposit",
                accountId: accountId,
                customerId: account.customerId,
                amount: amount,
                currency: "PKR",
                description: description || "Cash deposit",
                status: "completed",
                reference: generateId("REF"),
                createdAt: getNow(),
                completedAt: getNow()
            };

            accounts[index].balance =
                Number(account.balance || 0) + amount;

            accounts[index].availableBalance =
                Number(account.availableBalance || 0) + amount;

            saveCollection("accounts", accounts);
            saveTransaction(transaction);

            createLedgerEntry(
                transaction,
                accountId,
                "credit",
                amount
            );

            writeAudit("DEPOSIT_COMPLETED", {
                transactionId: transaction.id,
                accountId: accountId,
                amount: amount
            });

            publish("transaction.completed", transaction);

            return transaction;
        },

        withdraw: function (accountId, amount, description) {
            amount = requirePositiveAmount(amount);

            const accounts = getCollection("accounts");

            const index = accounts.findIndex(function (item) {
                return item.id === accountId;
            });

            if (index === -1) {
                throw new Error("Account not found.");
            }

            const account = accounts[index];

            validateTransaction(account, amount, "withdrawal");

            const transaction = {
                id: generateId("T"),
                type: "withdrawal",
                accountId: accountId,
                customerId: account.customerId,
                amount: amount,
                currency: "PKR",
                description: description || "Cash withdrawal",
                status: "completed",
                reference: generateId("REF"),
                createdAt: getNow(),
                completedAt: getNow()
            };

            accounts[index].balance =
                Number(account.balance || 0) - amount;

            accounts[index].availableBalance =
                Number(account.availableBalance || 0) - amount;

            saveCollection("accounts", accounts);
            saveTransaction(transaction);

            createLedgerEntry(
                transaction,
                accountId,
                "debit",
                amount
            );

            writeAudit("WITHDRAWAL_COMPLETED", {
                transactionId: transaction.id,
                accountId: accountId,
                amount: amount
            });

            publish("transaction.completed", transaction);

            return transaction;
        },

        transfer: function (
            fromAccountId,
            toAccountId,
            amount,
            description
        ) {
            amount = requirePositiveAmount(amount);

            if (fromAccountId === toAccountId) {
                throw new Error("Cannot transfer to the same account.");
            }

            const accounts = getCollection("accounts");

            const fromIndex = accounts.findIndex(function (item) {
                return item.id === fromAccountId;
            });

            const toIndex = accounts.findIndex(function (item) {
                return item.id === toAccountId;
            });

            if (fromIndex === -1 || toIndex === -1) {
                throw new Error("Source or destination account not found.");
            }

            const source = accounts[fromIndex];
            const destination = accounts[toIndex];

            validateTransaction(source, amount, "transfer");

            if (destination.status !== "active") {
                throw new Error("Destination account is not active.");
            }

            const transaction = {
                id: generateId("T"),
                type: "transfer",
                fromAccountId: fromAccountId,
                toAccountId: toAccountId,
                accountId: fromAccountId,
                customerId: source.customerId,
                amount: amount,
                currency: "PKR",
                description: description || "Account transfer",
                status: "completed",
                reference: generateId("REF"),
                createdAt: getNow(),
                completedAt: getNow()
            };

            // Update both accounts.
            accounts[fromIndex].balance =
                Number(source.balance || 0) - amount;

            accounts[fromIndex].availableBalance =
                Number(source.availableBalance || 0) - amount;

            accounts[toIndex].balance =
                Number(destination.balance || 0) + amount;

            accounts[toIndex].availableBalance =
                Number(destination.availableBalance || 0) + amount;

            saveCollection("accounts", accounts);
            saveTransaction(transaction);

            createLedgerEntry(
                transaction,
                fromAccountId,
                "debit",
                amount
            );

            createLedgerEntry(
                transaction,
                toAccountId,
                "credit",
                amount
            );

            writeAudit("TRANSFER_COMPLETED", {
                transactionId: transaction.id,
                fromAccountId: fromAccountId,
                toAccountId: toAccountId,
                amount: amount
            });

            publish("transaction.completed", transaction);

            return transaction;
        }
    };

    // -----------------------------------------
    // 6. BENEFICIARY SERVICE
    // -----------------------------------------

    const beneficiaryService = {

        getAll: function () {
            return getCollection("beneficiaries");
        },

        getCustomerBeneficiaries: function (customerId) {
            return getCollection("beneficiaries").filter(
                function (item) {
                    return item.customerId === customerId;
                }
            );
        },

        add: function (beneficiaryData) {
            requireValue(beneficiaryData, "Beneficiary information is required.");
            requireValue(
                beneficiaryData.customerId,
                "Customer ID is required."
            );

            const beneficiaries = getCollection("beneficiaries");

            const beneficiary = Object.assign({}, beneficiaryData, {
                id: beneficiaryData.id || generateId("B"),
                status: beneficiaryData.status || "pending",
                createdAt: getNow()
            });

            beneficiaries.push(beneficiary);
            saveCollection("beneficiaries", beneficiaries);

            writeAudit("BENEFICIARY_ADDED", {
                beneficiaryId: beneficiary.id
            });

            publish("beneficiary.created", beneficiary);

            return beneficiary;
        },

        updateStatus: function (beneficiaryId, status) {
            const beneficiaries = getCollection("beneficiaries");

            const index = beneficiaries.findIndex(function (item) {
                return item.id === beneficiaryId;
            });

            if (index === -1) {
                throw new Error("Beneficiary not found.");
            }

            beneficiaries[index].status = status;
            beneficiaries[index].updatedAt = getNow();

            saveCollection("beneficiaries", beneficiaries);

            return beneficiaries[index];
        }
    };

    // -----------------------------------------
    // 7. APPROVAL SERVICE
    // -----------------------------------------

    const approvalService = {

        getAll: function () {
            return getCollection("approvals");
        },

        getPending: function () {
            return getCollection("approvals").filter(function (item) {
                return item.status === "pending";
            });
        },

        decide: function (approvalId, decision, employeeId) {
            if (
                decision !== "approved" &&
                decision !== "rejected"
            ) {
                throw new Error("Decision must be approved or rejected.");
            }

            const approvals = getCollection("approvals");

            const index = approvals.findIndex(function (item) {
                return item.id === approvalId;
            });

            if (index === -1) {
                throw new Error("Approval request not found.");
            }

            if (approvals[index].status !== "pending") {
                throw new Error("This request has already been decided.");
            }

            approvals[index].status = decision;
            approvals[index].approvedBy = employeeId || null;
            approvals[index].decidedAt = getNow();

            saveCollection("approvals", approvals);

            writeAudit("APPROVAL_" + decision.toUpperCase(), {
                approvalId: approvalId,
                employeeId: employeeId || null
            });

            publish("approval.completed", approvals[index]);

            return approvals[index];
        }
    };

    // -----------------------------------------
    // 8. FRAUD DETECTION SERVICE
    // -----------------------------------------

    const fraudService = {

        getRules: function () {
            return getCollection("fraud_rules");
        },

        evaluate: function (transaction) {
            requireValue(transaction, "Transaction is required.");

            const rules = getCollection("fraud_rules");
            const alerts = [];

            rules.forEach(function (rule) {
                if (rule.enabled === false) {
                    return;
                }

                const ruleName = String(
                    rule.name || rule.type || ""
                ).toLowerCase();

                const threshold = Number(
                    rule.threshold || rule.limit || 0
                );

                let triggered = false;

                // Large transaction check.
                if (
                    ruleName.includes("large") &&
                    threshold > 0 &&
                    Number(transaction.amount) > threshold
                ) {
                    triggered = true;
                }

                // Check for missing transaction details.
                if (
                    ruleName.includes("missing") &&
                    (!transaction.accountId || !transaction.amount)
                ) {
                    triggered = true;
                }

                if (triggered) {
                    alerts.push({
                        id: generateId("FRAUD"),
                        ruleId: rule.id,
                        transactionId: transaction.id,
                        message: rule.name || "Fraud rule triggered",
                        status: "detected",
                        createdAt: getNow()
                    });
                }
            });

            alerts.forEach(function (alert) {
                writeAudit("FRAUD_ALERT", alert);
                publish("fraud.detected", alert);
            });

            return alerts;
        }
    };

    // -----------------------------------------
    // 9. NOTIFICATION SERVICE
    // -----------------------------------------

    const notificationService = {

        getAll: function () {
            return getCollection("notifications");
        },

        getCustomerNotifications: function (customerId) {
            return getCollection("notifications").filter(
                function (item) {
                    return item.customerId === customerId;
                }
            );
        },

        create: function (notificationData) {
            requireValue(
                notificationData,
                "Notification information is required."
            );

            const notifications = getCollection("notifications");

            const notification = Object.assign({}, notificationData, {
                id: notificationData.id || generateId("N"),
                read: false,
                createdAt: getNow()
            });

            notifications.push(notification);
            saveCollection("notifications", notifications);

            publish("notification.created", notification);

            return notification;
        },

        markAsRead: function (notificationId) {
            const notifications = getCollection("notifications");

            const index = notifications.findIndex(function (item) {
                return item.id === notificationId;
            });

            if (index === -1) {
                throw new Error("Notification not found.");
            }

            notifications[index].read = true;
            notifications[index].readAt = getNow();

            saveCollection("notifications", notifications);

            return notifications[index];
        }
    };

    // -----------------------------------------
    // 10. LOAN SERVICE
    // -----------------------------------------

    const loanService = {

        getAll: function () {
            return getCollection("loans");
        },

        getById: function (loanId) {
            return findRecord("loans", loanId);
        },

        apply: function (loanData) {
            requireValue(loanData, "Loan information is required.");
            requireValue(loanData.customerId, "Customer ID is required.");

            const customer = customerService.getById(
                loanData.customerId
            );

            if (!customer) {
                throw new Error("Customer not found.");
            }

            const amount = requirePositiveAmount(loanData.amount);

            const loans = getCollection("loans");

            const loan = Object.assign({}, loanData, {
                id: loanData.id || generateId("L"),
                amount: amount,
                status: "pending",
                appliedAt: getNow()
            });

            loans.push(loan);
            saveCollection("loans", loans);

            writeAudit("LOAN_APPLICATION_CREATED", {
                loanId: loan.id,
                customerId: loan.customerId
            });

            publish("loan.applied", loan);

            return loan;
        },

        updateStatus: function (loanId, status) {
            const loans = getCollection("loans");

            const index = loans.findIndex(function (item) {
                return item.id === loanId;
            });

            if (index === -1) {
                throw new Error("Loan not found.");
            }

            loans[index].status = status;
            loans[index].updatedAt = getNow();

            saveCollection("loans", loans);

            publish("loan.updated", loans[index]);

            return loans[index];
        }
    };

    // -----------------------------------------
    // 11. AUDIT SERVICE
    // -----------------------------------------

    const auditService = {

        getAll: function () {
            return getCollection("audit_log");
        },

        record: function (action, details) {
            requireValue(action, "Audit action is required.");

            return writeAudit(action, details);
        }
    };

    // -----------------------------------------
    // 12. SCHEDULED TRANSFER SERVICE
    // -----------------------------------------

    const scheduledTransferService = {

        getAll: function () {
            return getCollection("scheduled_transfers");
        },

        getCustomerTransfers: function (customerId) {
            return getCollection("scheduled_transfers").filter(
                function (item) {
                    return item.customerId === customerId;
                }
            );
        },

        create: function (transferData) {
            requireValue(
                transferData,
                "Scheduled transfer information is required."
            );

            requireValue(
                transferData.scheduledDate,
                "Scheduled date is required."
            );

            const transfer = Object.assign({}, transferData, {
                id: transferData.id || generateId("ST"),
                status: "scheduled",
                createdAt: getNow()
            });

            const transfers = getCollection("scheduled_transfers");

            transfers.push(transfer);
            saveCollection("scheduled_transfers", transfers);

            writeAudit("SCHEDULED_TRANSFER_CREATED", {
                transferId: transfer.id
            });

            return transfer;
        },

        cancel: function (transferId) {
            const transfers = getCollection("scheduled_transfers");

            const index = transfers.findIndex(function (item) {
                return item.id === transferId;
            });

            if (index === -1) {
                throw new Error("Scheduled transfer not found.");
            }

            if (transfers[index].status !== "scheduled") {
                throw new Error("Transfer cannot be cancelled.");
            }

            transfers[index].status = "cancelled";
            transfers[index].updatedAt = getNow();

            saveCollection("scheduled_transfers", transfers);

            return transfers[index];
        }
    };

    // -----------------------------------------
    // 13. PUBLIC SERVICE EXPORTS
    // -----------------------------------------

    return Object.freeze({
        customer: customerService,
        account: accountService,
        transaction: transactionService,
        beneficiary: beneficiaryService,
        approval: approvalService,
        fraud: fraudService,
        notification: notificationService,
        loan: loanService,
        audit: auditService,
        scheduledTransfer: scheduledTransferService,

        helpers: Object.freeze({
            generateId: generateId,
            getNow: getNow,
            getCollection: getCollection
        })
    });

})();
