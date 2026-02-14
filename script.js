// MFPS ESP Script for Frida
// Arena de Fuego Mod

Java.perform(function() {
    console.log("[*] MFPS ESP Script loaded!");
    
    // Get IL2CPP domain
    const domain = Il2Cpp.Domain.get();
    const assemblies = domain.assemblies;
    
    console.log("[*] Searching for MFPS classes...");
    
    // Find the classes we need
    let bl_GameManager = null;
    let MFPSPlayer = null;
    let Transform = null;
    let Camera = null;
    let Vector3 = null;
    let bl_PlayerHealthManagerBase = null;
    
    assemblies.forEach(function(assembly) {
        assembly.image.classes.forEach(function(klass) {
            if (klass.name === "bl_GameManager") {
                bl_GameManager = klass;
                console.log("[+] Found bl_GameManager");
            }
            if (klass.name === "MFPSPlayer") {
                MFPSPlayer = klass;
                console.log("[+] Found MFPSPlayer");
            }
            if (klass.name === "Transform") {
                Transform = klass;
                console.log("[+] Found Transform");
            }
            if (klass.name === "Camera") {
                Camera = klass;
                console.log("[+] Found Camera");
            }
            if (klass.name === "Vector3") {
                Vector3 = klass;
                console.log("[+] Found Vector3");
            }
            if (klass.name === "bl_PlayerHealthManagerBase") {
                bl_PlayerHealthManagerBase = klass;
                console.log("[+] Found bl_PlayerHealthManagerBase");
            }
        });
    });
    
    if (!bl_GameManager || !MFPSPlayer || !Transform || !Camera || !Vector3) {
        console.log("[-] Failed to find required classes!");
        return;
    }
    
    console.log("[*] All classes found! Setting up ESP...");
    
    // Get GameManager instance
    const getInstance = bl_GameManager.methods.get_Instance;
    
    // Hook Update or a frequent method to draw ESP
    setInterval(function() {
        try {
            const gameManager = getInstance.invoke();
            if (!gameManager) return;
            
            // Get OthersActorsInScene list
            const othersActors = gameManager.fields.OthersActorsInScene.value;
            if (!othersActors) return;
            
            const count = othersActors.size();
            if (count === 0) return;
            
            // Get camera for WorldToScreenPoint
            const cameraRendered = gameManager.fields.CameraRendered.value;
            if (!cameraRendered) return;
            
            console.log("[ESP] Players in scene: " + count);
            
            // Iterate through all players
            for (let i = 0; i < count; i++) {
                const player = othersActors.get(i);
                if (!player) continue;
                
                // Get player info
                const isAlive = player.fields.isAlive.value;
                if (!isAlive) continue;
                
                const actor = player.fields.Actor.value;
                if (!actor) continue;
                
                const name = player.fields.Name.value;
                const team = player.fields.Team.value;
                
                // Get position
                const position = actor.methods.get_position.invoke();
                
                // Convert to screen position
                const screenPos = cameraRendered.methods.WorldToScreenPoint.invoke(position);
                
                // Get health if available
                let health = "N/A";
                try {
                    const actorView = player.fields.m_actorView.value;
                    if (actorView) {
                        const gameObject = actorView.methods.get_gameObject.invoke();
                        const playerRefs = gameObject.methods.GetComponent.invoke("bl_PlayerReferences");
                        if (playerRefs) {
                            const healthManager = playerRefs.fields.playerHealthManager.value;
                            if (healthManager) {
                                health = healthManager.fields.currentHealth.value;
                            }
                        }
                    }
                } catch (e) {
                    // Health not available
                }
                
                console.log("[ESP] " + name + " | Team: " + team + " | HP: " + health + 
                           " | Pos: (" + position.x + ", " + position.y + ", " + position.z + ")" +
                           " | Screen: (" + screenPos.x + ", " + screenPos.y + ")");
            }
            
        } catch (e) {
            console.log("[-] ESP Error: " + e);
        }
    }, 1000); // Update every second
    
    console.log("[*] ESP is now running!");
});
