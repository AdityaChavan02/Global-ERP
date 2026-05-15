import { createBrowserRouter } from "react-router";
import Login from "./components/Login";
import Chat from "./components/Chat";

export const router = createBrowserRouter([
    {
        path: "/",
        Component: Login,
    },
    {
        path: "/chat",
        Component: Chat,
    },
]);
