/* ============================================
   VAULTX BANKING MANAGEMENT SYSTEM
   Software Design Patterns
   ============================================ */

window.VaultXPatterns = (() => {

    "use strict";


    // ==========================================
    // 1. SINGLETON PATTERN
    // Ensures only one shared application
    // configuration instance is used.
    // ==========================================

    class ApplicationConfig {

        constructor() {

            if (ApplicationConfig.instance) {
                return ApplicationConfig.instance;
            }

            this.appName = "VAULTX";
            this.currency = "PKR";
            this.version = "1.0.0";
            this.environment = "development";

            ApplicationConfig.instance = this;

        }

        getConfig() {

            return {
                appName: this.appName,
                currency: this.currency,
                version: this.version,
                environment: this.environment
            };

        }

    }

    const config = new ApplicationConfig();


    // ==========================================
    // 2. FACTORY PATTERN
    // Creates different banking account objects.
    // ==========================================

    class AccountFactory {

        static createAccount(details) {

            const supportedTypes = [
                "savings",
                "current",
                "fixed_deposit"
            ];

            if (!supportedTypes.includes(details.accountType)) {

                throw new Error(
                    "Unsupported account type."
                );

            }

            return {

                id: details.id,
                customerId: details.customerId,
                accountNumber: details.accountNumber,

                accountType: details.accountType,

                balance: details.balance ?? 0,

                availableBalance:
                    details.availableBalance ?? 0,

                currency: "PKR",

                status: "active",

                createdAt: new Date().toISOString()

            };

        }

    }


    // ==========================================
    // 3. STRATEGY PATTERN
    // Different transaction fee calculations.
    // ==========================================

    class FreeTransferStrategy {

        calculateFee() {
            return 0;
        }

    }


    class StandardTransferStrategy {

        calculateFee(amount) {

            if (amount <= 0) {
                throw new Error("Invalid amount.");
            }

            return 50;

        }

    }


    class PremiumTransferStrategy {

        calculateFee(amount) {

            if (amount <= 0) {
                throw new Error("Invalid amount.");
            }

            return amount * 0.001;

        }

    }


    class TransferFeeContext {

        constructor(strategy) {
            this.strategy = strategy;
        }

        setStrategy(strategy) {

            if (
                !strategy ||
                typeof strategy.calculateFee !== "function"
            ) {

                throw new Error(
                    "Invalid fee strategy."
                );

            }

            this.strategy = strategy;

        }

        calculate(amount) {

            return this.strategy.calculateFee(amount);

        }

    }


    // ==========================================
    // 4. CHAIN OF RESPONSIBILITY
    // Sequential transaction validation.
    // ==========================================

    class TransactionHandler {

        setNext(handler) {

            this.nextHandler = handler;

            return handler;

        }

        async handle(context) {

            if (this.nextHandler) {

                return await this.nextHandler.handle(
                    context
                );

            }

            return {
                approved: true,
                message: "All validation checks passed."
            };

        }

        reject(message) {

            return {
                approved: false,
                message
            };

        }

    }


    // Check transaction amount
    class AmountValidationHandler extends TransactionHandler {

        async handle(context) {

            const amount = context.amount;

            if (
                !Number.isFinite(amount) ||
                amount <= 0
            ) {

                return this.reject(
                    "Invalid transaction amount."
                );

            }

            return super.handle(context);

        }

    }


    // Check account status
    class AccountStatusHandler extends TransactionHandler {

        async handle(context) {

            if (
                !context.account ||
                context.account.status !== "active"
            ) {

                return this.reject(
                    "Account is not active."
                );

            }

            return super.handle(context);

        }

    }


    // Check available balance
    class BalanceValidationHandler extends TransactionHandler {

        async handle(context) {

            if (!context.account) {

                return this.reject(
                    "Account information is missing."
                );

            }

            if (
                context.amount >
                context.account.availableBalance
            ) {

                return this.reject(
                    "Insufficient available balance."
                );

            }

            return super.handle(context);

        }

    }


    // Check per-transaction limit
    class TransactionLimitHandler extends TransactionHandler {

        async handle(context) {

            const limit = context.perTransactionLimit;

            if (
                Number.isFinite(limit) &&
                context.amount > limit
            ) {

                return this.reject(
                    "Transaction exceeds the permitted limit."
                );

            }

            return super.handle(context);

        }

    }


    // ==========================================
    // 5. STATE PATTERN
    // Controls transaction lifecycle.
    // ==========================================

    class TransactionState {

        constructor(name) {
            this.name = name;
        }

        transition(transaction, nextState) {

            const allowed = {

                pending: [
                    "processing",
                    "rejected",
                    "cancelled"
                ],

                processing: [
                    "completed",
                    "failed"
                ],

                completed: [],
                failed: [],
                rejected: [],
                cancelled: []

            };

            const permitted = allowed[this.name] || [];

            if (!permitted.includes(nextState)) {

                throw new Error(
                    `Cannot transition from ${this.name} to ${nextState}.`
                );

            }

            transaction.state = new TransactionState(
                nextState
            );

            return transaction.state.name;

        }

    }


    // ==========================================
    // 6. COMMAND PATTERN
    // Encapsulates application operations.
    // ==========================================

    class Command {

        execute() {
            throw new Error(
                "Execute method must be implemented."
            );
        }

    }


    class CreateCustomerCommand extends Command {

        constructor(customer) {
            super();
            this.customer = customer;
        }

        execute() {

            if (!window.VaultXRepository) {

                throw new Error(
                    "Repository is not available."
                );

            }

            return VaultXRepository.insert(
                "customers",
                this.customer,
                "customers",
                "id"
            );

        }

    }


    class CommandInvoker {

        constructor() {
            this.history = [];
        }

        execute(command) {

            if (
                !command ||
                typeof command.execute !== "function"
            ) {

                throw new Error(
                    "Invalid command."
                );

            }

            const result = command.execute();

            this.history.push({
                command: command.constructor.name,
                executedAt: new Date().toISOString()
            });

            return result;

        }

        getHistory() {
            return [...this.history];
        }

    }


    // ==========================================
    // 7. ADAPTER PATTERN
    // Provides a common notification interface.
    // ==========================================

    class NotificationAdapter {

        constructor(provider) {

            if (
                !provider ||
                typeof provider.send !== "function"
            ) {

                throw new Error(
                    "Invalid notification provider."
                );

            }

            this.provider = provider;

        }

        sendNotification(notification) {

            return this.provider.send(notification);

        }

    }


    // Demonstration notification provider.
    // This does not send real emails or SMS.

    class ConsoleNotificationProvider {

        send(notification) {

            console.log(
                "VAULTX notification:",
                notification
            );

            return {
                success: true,
                channel: "console",
                message: "Demo notification generated."
            };

        }

    }


    // ==========================================
    // PUBLIC INTERFACE
    // ==========================================

    return {

        // Singleton
        config,

        // Factory
        AccountFactory,

        // Strategy
        FreeTransferStrategy,
        StandardTransferStrategy,
        PremiumTransferStrategy,
        TransferFeeContext,

        // Chain of Responsibility
        TransactionHandler,
        AmountValidationHandler,
        AccountStatusHandler,
        BalanceValidationHandler,
        TransactionLimitHandler,

        // State
        TransactionState,

        // Command
        Command,
        CreateCustomerCommand,
        CommandInvoker,

        // Adapter
        NotificationAdapter,
        ConsoleNotificationProvider

    };

})();
