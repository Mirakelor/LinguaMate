#include <libgen.h>
#include <mach-o/dyld.h>
#include <stdint.h>
#include <stdlib.h>
#include <unistd.h>

int main(int argc, char **argv) {
    char path[PATH_MAX];
    uint32_t size = sizeof(path);
    if (_NSGetExecutablePath(path, &size) != 0 || chdir(dirname(path)) || chdir("../../.."))
        return 1;

    const char runtime[] = "node_modules/electron/dist/Electron.app/Contents/MacOS/Electron";
    if (access(runtime, X_OK) || access(".venv/bin/linguamate", X_OK)) {
        execl("/usr/bin/osascript", "osascript", "-e",
              "display alert \"LinguaMate\" message \"Keep this launcher in the project folder. "
              "Run uv sync and npm ci there to install dependencies.\"", NULL);
        return 1;
    }
    if (access("dist/index.html", R_OK) ||
        system("test -z \"$(find ui asset public index.html -newer dist/index.html -print -quit)\"")) {
        if (system("ELECTRON_RUN_AS_NODE=1 node_modules/electron/dist/Electron.app/Contents/MacOS/Electron "
                   "node_modules/vite/bin/vite.js build --logLevel error")) {
            execl("/usr/bin/osascript", "osascript", "-e",
                  "display alert \"LinguaMate\" message \"Build failed. Run npm run build for details.\"", NULL);
            return 1;
        }
    }

    char *args[argc + 2];
    args[0] = (char *)runtime;
    args[1] = ".";
    for (int i = 1; i <= argc; i++)
        args[i + 1] = argv[i];
    execv(runtime, args);
    return 1;
}
