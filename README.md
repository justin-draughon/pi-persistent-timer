# Pi Persistent Timer

Use the selected Pi model and tools to keep working in the current project. Tested with Pi 1.10.0. The extension has no runtime dependencies. Each Pi instance uses its own provider settings.

## Install

Run this command in your terminal to install the plugin from the public GitHub repository.

```sh
pi install git:github.com/justin-draughon/pi-persistent-timer
```

Restart Pi or enter `/reload`, then run `/persistent help`. To pin version 1.0.0, append `@v1.0.0` to the source when installing. Use only one installation method per Pi profile.

### Local alternatives

Keep this folder in a permanent location. From inside the folder run `pi install .` or use `pi install /absolute/path/to/folder` from elsewhere. Restart Pi or enter `/reload`. Run `/persistent help` to check the installation.

Alternatively, copy just `pi-persistent-timer.js` to `~/.pi/agent/extensions/` and reload Pi. If you use a custom Pi agent directory, use its extensions folder. Choose one installation method. Skip installation on profiles that already provide `/persistent`. The stock `pi-persistent` commands `/goal` and `/persist` can coexist with this extension.

## Use

```text
/persistent
/persistent 45m Improve the parser and verify edge cases
/persistent until-stop Work through the agreed task list
/persistent status
/persistent stop
```

The interactive prompt confirms the project, model, and task. Pi can edit your actual files. Each completed response triggers another pass. Timed runs accept seconds, minutes or hours up to 24 hours. `until-stop` has no timer or spending cap. Press Escape or enter `/persistent stop` to cancel. Existing edits remain. Keep Pi open. Errors, requests for human input, model or session changes and reloads can end a run early.

The portable version covers in-session work only. Docker, the CSV demo and isolated checkpoints belong to the separate development companion.

## Update or remove

For the unpinned Git install, use `pi update --extensions` to update extensions. Remove this package with `pi remove git:github.com/justin-draughon/pi-persistent-timer`. If pinned, include the same tag when removing it. Reload Pi after changes.

Replace the files at the same location and reload Pi to update. For a local package, use `pi remove /absolute/path/to/folder` and reload. For a directly copied extension, move the file out of the extensions directory and reload.
