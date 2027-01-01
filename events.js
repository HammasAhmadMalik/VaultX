/* ============================================
   VAULTX BANKING MANAGEMENT SYSTEM
   Event Management System
   Design Pattern: Observer / Publish-Subscribe
   ============================================ */

window.VaultXEvents = (() => {

    "use strict";

    // Store registered event listeners
    const listeners = new Map();

    // Generate unique subscription IDs
    let subscriptionCounter = 0;


    // Subscribe to an event
    function subscribe(eventName, callback) {

        if (
            typeof eventName !== "string" ||
            !eventName.trim()
        ) {
            throw new Error("Invalid event name.");
        }

        if (typeof callback !== "function") {
            throw new Error("Callback must be a function.");
        }

        if (!listeners.has(eventName)) {
            listeners.set(eventName, new Map());
        }

        const subscriptionId =
            `SUB_${++subscriptionCounter}`;

        listeners.get(eventName).set(
            subscriptionId,
            callback
        );

        // Return unsubscribe function
        return function unsubscribe() {

            const eventListeners = listeners.get(eventName);

            if (!eventListeners) {
                return false;
            }

            const removed = eventListeners.delete(
                subscriptionId
            );

            if (eventListeners.size === 0) {
                listeners.delete(eventName);
            }

            return removed;

        };

    }


    // Publish an event
    function publish(eventName, payload = {}) {

        if (typeof eventName !== "string") {
            throw new Error("Invalid event name.");
        }

        const eventListeners = listeners.get(eventName);

        if (!eventListeners || eventListeners.size === 0) {
            return {
                eventName,
                notified: 0,
                errors: []
            };
        }

        const event = Object.freeze({
            name: eventName,
            payload,
            timestamp: new Date().toISOString()
        });

        let notified = 0;

        const errors = [];

        // Notify every registered observer
        for (const callback of eventListeners.values()) {

            try {

                callback(event);
                notified++;

            } catch (error) {

                errors.push({
                    message: error.message
                });

                console.error(
                    `Event listener failed: ${eventName}`,
                    error
                );

            }

        }

        return {
            eventName,
            notified,
            errors
        };

    }


    // Remove all listeners for an event
    function clear(eventName) {

        if (eventName) {

            return listeners.delete(eventName);

        }

        listeners.clear();

        return true;

    }


    // Get registered event information
    function getEventInfo() {

        const information = [];

        for (const [eventName, callbacks] of listeners) {

            information.push({
                eventName,
                subscriberCount: callbacks.size
            });

        }

        return information;

    }


    // Check whether an event has subscribers
    function hasSubscribers(eventName) {

        return (
            listeners.has(eventName) &&
            listeners.get(eventName).size > 0
        );

    }


    // Public interface
    return {

        subscribe,
        publish,
        clear,
        getEventInfo,
        hasSubscribers

    };

})();

