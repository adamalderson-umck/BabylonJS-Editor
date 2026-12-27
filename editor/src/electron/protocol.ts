import { app, ipcMain, shell } from "electron";

// Running a checkout must not replace the installed editor's URL handler.
if (app.isPackaged) {
	app.setAsDefaultProtocolClient("babylonjs-editor");
}

ipcMain.on("app:open-url", (_, url) => {
	shell.openExternal(url);
});
