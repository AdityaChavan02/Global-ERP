import { createBrowserRouter } from "react-router";
import Login from "./components/Login";
import Chat from "./components/chat";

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
