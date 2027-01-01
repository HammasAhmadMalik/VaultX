/* ============================================
   VAULTX BANKING MANAGEMENT SYSTEM
   Simulation Clock
   Time Management Service
   ============================================ */

window.VaultXClock = (() => {

    "use strict";

    // Clock configuration
    const DEFAULT_SPEED = 1;

    let simulatedTime = new Date();
    let mode = "real";
    let speed = DEFAULT_SPEED;
    let paused = false;

    const listeners = new Set();


    // Get current application time
    function now() {

        if (mode === "real") {
            return new Date();
        }

        return new Date(simulatedTime.getTime());

    }


    // Get current timestamp
    function timestamp() {

        return now().toISOString();

    }


    // Get current date
    function today() {

        return timestamp().slice(0, 10);

    }


    // Notify clock subscribers
    function notify() {

        const event = {
            time: now(),
            mode,
            speed,
            paused
        };

        listeners.forEach(callback => {

            try {

                callback(event);

            } catch (error) {

                console.error(
                    "Clock subscriber error:",
                    error
                );

            }

        });

        // Integrate with application event system
        if (window.VaultXEvents) {

            VaultXEvents.publish(
                "clock.updated",
                event
            );

        }

    }


    // Subscribe to clock changes
    function subscribe(callback) {

        if (typeof callback !== "function") {

            throw new Error(
                "Clock subscriber must be a function."
            );

        }

        listeners.add(callback);

        return function unsubscribe() {

            return listeners.delete(callback);

        };

    }


    // Switch to simulation mode
    function startSimulation(startDate = new Date()) {

        const date = new Date(startDate);

        if (Number.isNaN(date.getTime())) {

            throw new Error(
                "Invalid simulation start date."
            );

        }

        simulatedTime = date;
        mode = "simulation";
        paused = false;

        notify();

        return now();

    }


    // Switch back to real computer time
    function useRealTime() {

        mode = "real";
        paused = false;
        speed = DEFAULT_SPEED;

        notify();

        return now();

    }


    // Advance simulated time
    function advance(value, unit = "hours") {

        if (mode !== "simulation") {

            throw new Error(
                "Start simulation mode before advancing time."
            );

        }

        if (paused) {

            throw new Error(
                "Clock is paused."
            );

        }

        if (!Number.isFinite(value) || value < 0) {

            throw new Error(
                "Advance value must be a non-negative number."
            );

        }

        const units = {
            milliseconds: 1,
            seconds: 1000,
            minutes: 60000,
            hours: 3600000,
            days: 86400000,
            weeks: 604800000
        };

        if (!Object.prototype.hasOwnProperty.call(units, unit)) {

            throw new Error(
                "Unsupported time unit."
            );

        }

        simulatedTime = new Date(
            simulatedTime.getTime() + value * units[unit]
        );

        notify();

        return now();

    }


    // Set an exact simulated date
    function set(date) {

        if (mode !== "simulation") {

            throw new Error(
                "Simulation mode is required."
            );

        }

        const newDate = new Date(date);

        if (Number.isNaN(newDate.getTime())) {

            throw new Error(
                "Invalid date."
            );

        }

        simulatedTime = newDate;

        notify();

        return now();

    }


    // Pause simulation
    function pause() {

        if (mode !== "simulation") {
            return false;
        }

        paused = true;

        notify();

        return true;

    }


    // Resume simulation
    function resume() {

        if (mode !== "simulation") {
            return false;
        }

        paused = false;

        notify();

        return true;

    }


    // Change simulation speed
    function setSpeed(multiplier) {

        if (
            !Number.isFinite(multiplier) ||
            multiplier <= 0
        ) {

            throw new Error(
                "Speed must be greater than zero."
            );

        }

        speed = multiplier;

        notify();

        return speed;

    }


    // Get clock information
    function getStatus() {

        return {

            currentTime: timestamp(),

            currentDate: today(),

            mode,

            speed,

            paused

        };

    }


    // Compare two dates
    function hasPassed(targetDate) {

        const target = new Date(targetDate);

        if (Number.isNaN(target.getTime())) {

            throw new Error(
                "Invalid target date."
            );

        }

        return now().getTime() >= target.getTime();

    }


    // Calculate time remaining
    function timeRemaining(targetDate) {

        const target = new Date(targetDate);

        if (Number.isNaN(target.getTime())) {

            throw new Error(
                "Invalid target date."
            );

        }

        return Math.max(
            0,
            target.getTime() - now().getTime()
        );

    }


    // Reset clock
    function reset() {

        mode = "real";
        speed = DEFAULT_SPEED;
        paused = false;
        simulatedTime = new Date();

        notify();

        return now();

    }


    // Public interface
    return {

        now,
        timestamp,
        today,

        subscribe,

        startSimulation,
        useRealTime,

        advance,
        set,

        pause,
        resume,

        setSpeed,
        getStatus,

        hasPassed,
        timeRemaining,

        reset

    };

})();
