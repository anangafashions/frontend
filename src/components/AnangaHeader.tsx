"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Search, UserRound, ShoppingBag } from "lucide-react";
import { getStoredAuth, logoutUser, type StoredAuth } from "@/lib/auth";
import {
    getCartCount,
    CART_CHANGED_EVENT_NAME,
    BAG_OPEN_EVENT_NAME,
} from "@/lib/cart";
import AnangaBagDrawer from "./AnangaBagDrawer";
import "./AnangaHeader.css";

const API_BASE_URL = "http://localhost:8082";

export default function AnangaHeader() {
    const router = useRouter();
    const [logoUrl, setLogoUrl] = useState("");
    const [auth, setAuth] = useState<StoredAuth | null>(null);
    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const [cartCount, setCartCount] = useState(0);
    const [isBagOpen, setIsBagOpen] = useState(false);

    useEffect(() => {
        async function loadLogo() {
            try {
                const response = await fetch(
                    `${API_BASE_URL}/api/products/brand-logo-url`,
                    { cache: "no-store" }
                );

                if (!response.ok) {
                    throw new Error("Failed to load ANANGA logo");
                }

                const data = await response.json();
                setLogoUrl(data.imageUrl);
            } catch (error) {
                console.error("Logo loading failed:", error);
            }
        }

        loadLogo();
    }, []);

    useEffect(() => {
        const syncAuth = () => setAuth(getStoredAuth());

        syncAuth();
        window.addEventListener("ananga-auth-changed", syncAuth);
        window.addEventListener("storage", syncAuth);

        // Also synchronize when the user returns to this browser tab.
        window.addEventListener("focus", syncAuth);

        return () => {
            window.removeEventListener("ananga-auth-changed", syncAuth);
            window.removeEventListener("storage", syncAuth);
            window.removeEventListener("focus", syncAuth);
        };
    }, []);

    useEffect(() => {
        const syncCartCount = () => setCartCount(getCartCount());
        const handleOpenBag = () => setIsBagOpen(true);

        syncCartCount();
        window.addEventListener(CART_CHANGED_EVENT_NAME, syncCartCount);
        window.addEventListener("storage", syncCartCount);
        window.addEventListener(BAG_OPEN_EVENT_NAME, handleOpenBag);

        return () => {
            window.removeEventListener(CART_CHANGED_EVENT_NAME, syncCartCount);
            window.removeEventListener("storage", syncCartCount);
            window.removeEventListener(BAG_OPEN_EVENT_NAME, handleOpenBag);
        };
    }, []);

    async function handleLogout() {
        if (isLoggingOut) return;

        setIsLoggingOut(true);

        try {
            await logoutUser();
        } catch (error) {
            // The auth helper clears the local session in its finally block.
            // Continue to Login even if the server cannot be reached.
            console.error("Logout request failed:", error);
        } finally {
            setAuth(null);
            setIsLoggingOut(false);
            router.push("/login");
        }
    }

    return (
        <>
        <header className="ananga-header">
            <Link href="/" className="ananga-brand" aria-label="ANANGA Home">
                {logoUrl && (
                    <img
                        src={logoUrl}
                        alt="ANANGA phoenix emblem"
                        className="ananga-logo"
                    />
                )}

                <div className="ananga-brand-text">
                    <div className="ananga-wordmark">
                        ANANGA<span className="registered">®</span>
                    </div>

                    <div className="ananga-tagline">
                        <span className="tagline-line" />
                        <span>WEAR THE UNSEEN</span>
                        <span className="tagline-line" />
                    </div>
                </div>
            </Link>

            <nav className="ananga-navigation">
                <a href="/new-arrivals">New Arrivals</a>
                <a href="/hoodies">Hoodies</a>
                <a href="/t-shirts">T-Shirts</a>
                <a href="/polos">Polos</a>
            </nav>

            <div className="ananga-header-actions">
                {auth && (
                    <div className="ananga-user-greeting">
                        <span className="ananga-user-name">
                            Hi, {auth.fullName}
                        </span>
                        <button
                            type="button"
                            className="ananga-logout-link"
                            onClick={handleLogout}
                            disabled={isLoggingOut}
                        >
                            {isLoggingOut ? "Signing out..." : "Bye."}
                        </button>
                    </div>
                )}

                <div className="ananga-header-icon-row">
                    <button
                        type="button"
                        aria-label="Search"
                        className="ananga-header-icon-button"
                    >
                        <Search size={22} strokeWidth={1.7} />
                    </button>

                    <button
                        type="button"
                        aria-label="Account"
                        className="ananga-header-icon-button"
                        onClick={() =>
                            router.push(
                                auth
                                    ? auth.role === "ADMIN"
                                        ? "/admin"
                                        : "/customer"
                                    : "/login"
                            )
                        }
                    >
                        <UserRound size={22} strokeWidth={1.8} />
                    </button>

                    <button
                        type="button"
                        aria-label={`Shopping bag, ${cartCount} items`}
                        className="ananga-header-icon-button"
                        onClick={() => setIsBagOpen(true)}
                    >
                        <ShoppingBag size={22} strokeWidth={1.8} />
                        {cartCount > 0 && (
                            <span className="ananga-cart-count">
                                {cartCount > 99 ? "99+" : cartCount}
                            </span>
                        )}
                    </button>
                </div>
            </div>
        </header>
        <AnangaBagDrawer
            isOpen={isBagOpen}
            onClose={() => setIsBagOpen(false)}
        />
        </>
    );
}
