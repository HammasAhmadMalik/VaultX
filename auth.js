/* ============================================
   VAULTX BANKING MANAGEMENT SYSTEM
   File: auth.js
   Authentication & Authorization
   Design: Module Pattern + RBAC
   ============================================ */

window.VaultXAuth = (() => {

    "use strict";

    // ------------------------------------------
    // 1. CONFIGURATION
    // ------------------------------------------

    const SESSION_KEY = "vaultx_current_session";

    const SESSION_DURATION = 30 * 60 * 1000;

    const Repository = window.VaultXRepository;
    const Events = window.VaultXEvents;

    if (!Repository) {
        throw new Error("Repository is required.");
    }

    // ------------------------------------------
    // 2. ROLE DEFINITIONS
    // ------------------------------------------

    const ROLES = Object.freeze({

        CUSTOMER: "customer",
        EMPLOYEE: "employee",
        TELLER: "teller",
        MANAGER: "manager",
        ADMIN: "admin",
        AUDITOR: "auditor"

    });

    // ------------------------------------------
    // 3. PERMISSION DEFINITIONS
    // ------------------------------------------

    const PERMISSIONS = Object.freeze({

        customer: [
            "profile.view",
            "account.view",
            "transaction.view",
            "transaction.create",
            "beneficiary.view",
            "beneficiary.create",
            "notification.view",
            "loan.apply"
        ],

        employee: [
            "customer.view",
            "account.view",
            "transaction.view",
            "transaction.deposit",
            "transaction.withdraw",
            "transaction.create",
            "beneficiary.view",
            "beneficiary.create",
            "notification.view",
            "dispute.view"
        ],

        teller: [
            "customer.view",
            "account.view",
            "transaction.view",
            "transaction.deposit",
            "transaction.withdraw",
            "beneficiary.view"
        ],

        manager: [
            "customer.view",
            "account.view",
            "transaction.view",
            "approval.view",
            "approval.decide",
            "fraud.view",
            "loan.view",
            "loan.decide",
            "dispute.view"
        ],

        admin: [
            "system.view",
            "system.manage",
            "customer.view",
            "customer.manage",
            "account.view",
            "account.manage",
            "transaction.view",
            "user.view",
            "user.manage",
            "audit.view",
            "fraud.view",
            "approval.view"
        ],

        auditor: [
            "customer.view",
            "account.view",
            "transaction.view",
            "audit.view",
            "fraud.view",
            "approval.view",
            "loan.view",
            "dispute.view"
        ]

    });

    // ------------------------------------------
    // 4. INTERNAL SESSION STATE
    // ------------------------------------------

    let currentSession = null;

    // ------------------------------------------
    // 5. HELPER FUNCTIONS
    // ------------------------------------------

    function normalize(value) {

        return String(value || "")
            .trim()
            .toLowerCase();

    }

    function getUsers() {

        const users = Repository.getCollection(
            "users",
            "users"
        );

        return Array.isArray(users) ? users : [];

    }

    function getUserRole(user) {

        let role = normalize(
            user.role ||
            user.userType ||
            user.accountType
        );

        // Support existing employee records.
        if (role === "staff") {
            role = "employee";
        }

        return role;

    }

    function sanitizeUser(user) {

        return {

            id: user.id,

            username: user.username || null,

            email: user.email || null,

            name:
                user.name ||
                user.fullName ||
                user.username ||
                "User",

            role: getUserRole(user),

            customerId: user.customerId || null,

            status: user.status || "active"

        };

    }

    function emit(eventName, payload) {

        if (Events && typeof Events.publish === "function") {

            Events.publish(eventName, payload);

        }

    }

    function createSession(user) {

        const now = Date.now();

        return {

            sessionId:
                "SESSION-" +
                now.toString(36).toUpperCase(),

            user: sanitizeUser(user),

            createdAt: now,

            expiresAt: now + SESSION_DURATION

        };

    }

    // ------------------------------------------
    // 6. SESSION STORAGE
    // ------------------------------------------

    function saveSession(session) {

        try {

            localStorage.setItem(
                SESSION_KEY,
                JSON.stringify(session)
            );

            currentSession = session;

        } catch (error) {

            throw new Error(
                "Unable to save login session."
            );

        }

    }

    function loadSession() {

        try {

            const stored = localStorage.getItem(
                SESSION_KEY
            );

            if (!stored) {

                currentSession = null;
                return null;

            }

            const session = JSON.parse(stored);

            if (
                !session ||
                !session.user ||
                !session.expiresAt
            ) {

                clearSession();
                return null;

            }

            if (Date.now() >= session.expiresAt) {

                clearSession();
                return null;

            }

            currentSession = session;

            return session;

        } catch (error) {

            clearSession();
            return null;

        }

    }

    function clearSession() {

        try {

            localStorage.removeItem(SESSION_KEY);

        } catch (error) {

            console.error(
                "Unable to clear session:",
                error
            );

        }

        currentSession = null;

    }

    // ------------------------------------------
    // 7. LOGIN
    // ------------------------------------------

    function login(identifier, password) {

        if (
            typeof identifier !== "string" ||
            !identifier.trim()
        ) {

            throw new Error(
                "Username or email is required."
            );

        }

        if (
            typeof password !== "string" ||
            !password
        ) {

            throw new Error(
                "Password is required."
            );

        }

        const users = getUsers();

        const normalizedIdentifier = normalize(identifier);

        const user = users.find(function (item) {

            return (
                normalize(item.username) === normalizedIdentifier ||
                normalize(item.email) === normalizedIdentifier
            );

        });

        if (!user) {

            emit("auth.login_failed", {
                reason: "invalid_credentials"
            });

            throw new Error(
                "Invalid username or password."
            );

        }

        // Demo-only plaintext password verification.
        // Production applications must use secure
        // server-side password hashing.

        if (
            typeof user.password !== "string" ||
            user.password !== password
        ) {

            emit("auth.login_failed", {
                reason: "invalid_credentials"
            });

            throw new Error(
                "Invalid username or password."
            );

        }

        if (
            normalize(user.status || "active") !== "active"
        ) {

            throw new Error(
                "This account is inactive."
            );

        }

        const role = getUserRole(user);

        if (
            !Object.prototype.hasOwnProperty.call(
                PERMISSIONS,
                role
            )
        ) {

            throw new Error(
                "User role is not supported."
            );

        }

        // Replace previous session.

        clearSession();

        const session = createSession(user);

        saveSession(session);

        emit("user.logged_in", {

            user: session.user,

            sessionId: session.sessionId

        });

        return {

            success: true,

            message: "Login successful.",

            user: session.user,

            expiresAt: session.expiresAt

        };

    }

    // ------------------------------------------
    // 8. LOGOUT
    // ------------------------------------------

    function logout() {

        const previousUser = currentSession
            ? currentSession.user
            : null;

        clearSession();

        emit("user.logged_out", {

            user: previousUser

        });

        return {

            success: true,

            message: "Logout successful."

        };

    }

    // ------------------------------------------
    // 9. CURRENT USER
    // ------------------------------------------

    function getCurrentUser() {

        const session = loadSession();

        return session
            ? { ...session.user }
            : null;

    }

    function isAuthenticated() {

        return getCurrentUser() !== null;

    }

    function getCurrentRole() {

        const user = getCurrentUser();

        return user ? user.role : null;

    }

    // ------------------------------------------
    // 10. PERMISSION CHECKING
    // ------------------------------------------

    function hasPermission(permission) {

        const user = getCurrentUser();

        if (!user) {
            return false;
        }

        const permissions =
            PERMISSIONS[user.role] || [];

        return permissions.includes(permission);

    }

    function hasAnyPermission(permissionList) {

        if (!Array.isArray(permissionList)) {
            return false;
        }

        return permissionList.some(function (permission) {

            return hasPermission(permission);

        });

    }

    function hasAllPermissions(permissionList) {

        if (!Array.isArray(permissionList)) {
            return false;
        }

        return permissionList.every(function (permission) {

            return hasPermission(permission);

        });

    }

    // ------------------------------------------
    // 11. ROLE CHECKING
    // ------------------------------------------

    function hasRole(role) {

        const currentRole = getCurrentRole();

        return currentRole === normalize(role);

    }

    function hasAnyRole(roleList) {

        if (!Array.isArray(roleList)) {
            return false;
        }

        return roleList.some(function (role) {

            return hasRole(role);

        });

    }

    // ------------------------------------------
    // 12. SESSION MANAGEMENT
    // ------------------------------------------

    function getSession() {

        const session = loadSession();

        return session
            ? { ...session }
            : null;

    }

    function getSessionExpiry() {

        const session = loadSession();

        return session ? session.expiresAt : null;

    }

    function refreshSession() {

        const session = loadSession();

        if (!session) {
            return false;
        }

        session.expiresAt =
            Date.now() + SESSION_DURATION;

        saveSession(session);

        return true;

    }

    function checkSession() {

        return loadSession() !== null;

    }

    // ------------------------------------------
    // 13. ROLE-BASED PORTAL ROUTING
    // ------------------------------------------

    function getPortal() {

        const role = getCurrentRole();

        const portals = {

            customer: "customer",

            employee: "employee",

            teller: "teller",

            manager: "manager",

            admin: "admin",

            auditor: "auditor"

        };

        return portals[role] || null;

    }

    // ------------------------------------------
    // 14. PUBLIC INTERFACE
    // ------------------------------------------

    return Object.freeze({

        ROLES,

        PERMISSIONS,

        login,
        logout,

        getCurrentUser,
        getCurrentRole,

        isAuthenticated,

        hasPermission,
        hasAnyPermission,
        hasAllPermissions,

        hasRole,
        hasAnyRole,

        getSession,
        getSessionExpiry,

        refreshSession,
        checkSession,

        getPortal

    });

})();