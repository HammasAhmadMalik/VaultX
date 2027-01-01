/* ============================================
   VAULTX BANKING MANAGEMENT SYSTEM
   Repository Layer
   Design Pattern: Repository Pattern
   ============================================ */

window.VaultXRepository = (() => {

    "use strict";

    // Storage configuration
    const STORAGE_PREFIX = "vaultx_data_";

    // All initial JSON files
    const DATA_FILES = {
        users: "users.json",
        customers: "customers.json",
        accounts: "accounts.json",
        products: "products.json",
        limits: "limits.json",
        ledger_entries: "ledger_entries.json",
        transactions: "transactions.json",
        beneficiaries: "beneficiaries.json",
        scheduled_transfers: "scheduled_transfers.json",
        approvals: "approvals.json",
        fraud_rules: "fraud_rules.json",
        disputes: "disputes.json",
        loans: "loans.json",
        notifications: "notifications.json",
        audit_log: "audit_log.json"
    };


    // Check whether a dataset exists
    function exists(name) {

        return Object.prototype.hasOwnProperty.call(
            DATA_FILES,
            name
        );

    }


    // Validate dataset name
    function validateName(name) {

        if (!exists(name)) {
            throw new Error(
                `Unknown dataset: ${name}`
            );
        }

    }


    // Generate storage key
    function storageKey(name) {

        validateName(name);

        return STORAGE_PREFIX + name;

    }


    // Deep copy data to avoid accidental mutations
    function clone(data) {

        return JSON.parse(JSON.stringify(data));

    }


    // Validate JSON-compatible data
    function validateData(data) {

        if (data === undefined) {
            throw new Error("Data cannot be undefined.");
        }

        const serialized = JSON.stringify(data);

        if (serialized === undefined) {
            throw new Error("Invalid data format.");
        }

        return serialized;

    }


    // Load initial data from JSON files
    async function loadSeedFile(name) {

        validateName(name);

        const response = await fetch(
            DATA_FILES[name],
            { cache: "no-store" }
        );

        if (!response.ok) {

            throw new Error(
                `Could not load ${DATA_FILES[name]}`
            );

        }

        const data = await response.json();

        return data;

    }


    // Save data in browser localStorage
    function save(name, data) {

        validateName(name);

        const serialized = validateData(data);

        try {

            localStorage.setItem(
                storageKey(name),
                serialized
            );

        } catch (error) {

            throw new Error(
                `Storage failed for ${name}: ${error.message}`
            );

        }

        return clone(data);

    }


    // Retrieve data from localStorage
    function get(name) {

        validateName(name);

        const storedData = localStorage.getItem(
            storageKey(name)
        );

        if (storedData === null) {
            return null;
        }

        try {

            return JSON.parse(storedData);

        } catch (error) {

            throw new Error(
                `Stored data for ${name} is corrupted.`
            );

        }

    }


    // Load all datasets
    async function loadAll() {

        const names = Object.keys(DATA_FILES);

        const results = await Promise.all(
            names.map(async name => {

                const existingData = get(name);

                // Preserve existing user changes
                if (existingData !== null) {

                    return {
                        name,
                        source: "localStorage"
                    };

                }

                // Load initial JSON data
                const seedData = await loadSeedFile(name);

                save(name, seedData);

                return {
                    name,
                    source: "JSON"
                };

            })
        );

        return results;

    }


    // Get records from an array or wrapped collection
    function getCollection(name, collectionKey = null) {

        const data = get(name);

        if (data === null) {
            return [];
        }

        if (Array.isArray(data)) {
            return clone(data);
        }

        if (
            collectionKey &&
            Array.isArray(data[collectionKey])
        ) {

            return clone(data[collectionKey]);

        }

        throw new Error(
            `${name} does not contain a valid collection.`
        );

    }


    // Save a collection while preserving its wrapper
    function saveCollection(
        name,
        records,
        collectionKey = null
    ) {

        if (!Array.isArray(records)) {

            throw new Error(
                "Collection must be an array."
            );

        }

        const currentData = get(name);

        if (Array.isArray(currentData) || currentData === null) {

            return save(name, records);

        }

        if (!collectionKey) {

            throw new Error(
                "Collection key is required for wrapped data."
            );

        }

        const updatedData = {
            ...currentData,
            [collectionKey]: clone(records)
        };

        return save(name, updatedData);

    }


    // Find a record using its ID
    function findById(
        name,
        id,
        collectionKey = null,
        idField = "id"
    ) {

        const records = getCollection(
            name,
            collectionKey
        );

        return records.find(
            record => record[idField] === id
        ) || null;

    }


    // Insert a new record
    function insert(
        name,
        record,
        collectionKey = null,
        idField = "id"
    ) {

        if (!record || typeof record !== "object") {

            throw new Error(
                "A valid record is required."
            );

        }

        if (!record[idField]) {

            throw new Error(
                `Record must have ${idField}.`
            );

        }

        const records = getCollection(
            name,
            collectionKey
        );

        const duplicate = records.some(
            item => item[idField] === record[idField]
        );

        if (duplicate) {

            throw new Error(
                "Record with this ID already exists."
            );

        }

        records.push(clone(record));

        saveCollection(
            name,
            records,
            collectionKey
        );

        return clone(record);

    }


    // Update an existing record
    function update(
        name,
        id,
        changes,
        collectionKey = null,
        idField = "id"
    ) {

        if (!changes || typeof changes !== "object") {

            throw new Error(
                "Valid update information is required."
            );

        }

        const records = getCollection(
            name,
            collectionKey
        );

        const index = records.findIndex(
            item => item[idField] === id
        );

        if (index === -1) {

            throw new Error(
                `Record ${id} was not found.`
            );

        }

        if (
            Object.prototype.hasOwnProperty.call(
                changes,
                idField
            ) &&
            changes[idField] !== id
        ) {

            throw new Error(
                "Record IDs cannot be changed."
            );

        }

        records[index] = {
            ...records[index],
            ...clone(changes)
        };

        saveCollection(
            name,
            records,
            collectionKey
        );

        return clone(records[index]);

    }


    // Delete a record
    function remove(
        name,
        id,
        collectionKey = null,
        idField = "id"
    ) {

        const records = getCollection(
            name,
            collectionKey
        );

        const filteredRecords = records.filter(
            item => item[idField] !== id
        );

        if (filteredRecords.length === records.length) {

            throw new Error(
                `Record ${id} was not found.`
            );

        }

        saveCollection(
            name,
            filteredRecords,
            collectionKey
        );

        return true;

    }


    // Reset demo data to original JSON seed files
    async function reset() {

        Object.keys(DATA_FILES).forEach(name => {

            localStorage.removeItem(
                storageKey(name)
            );

        });

        return await loadAll();

    }


    // Check repository initialization
    function isInitialized() {

        return Object.keys(DATA_FILES).every(
            name => get(name) !== null
        );

    }


    // Public repository interface
    return {

        loadAll,
        loadSeedFile,

        get,
        save,

        getCollection,
        saveCollection,

        findById,
        insert,
        update,
        remove,

        reset,
        isInitialized,

        DATA_FILES

    };

})();
