console.log("[*] MFPS ESP - Waiting for IL2CPP...");

let espData = {
    players: []
};

function waitForIl2Cpp() {
    return new Promise((resolve) => {
        const checkInterval = setInterval(() => {
            try {
                if (Il2Cpp && Il2Cpp.Domain) {
                    clearInterval(checkInterval);
                    console.log("[+] IL2CPP ready!");
                    resolve();
                }
            } catch (e) {}
        }, 500);
    });
}

async function startESP() {
    await waitForIl2Cpp();
    
    console.log("[*] Loading MFPS ESP...");
    
    const domain = Il2Cpp.Domain.get();
    const assemblies = domain.assemblies;
    
    let classes = {
        bl_GameManager: null,
        MFPSPlayer: null,
        Camera: null,
        Vector3: null,
        GUI: null,
        Color: null,
        Rect: null,
        Screen: null,
        MonoBehaviour: null
    };
    
    assemblies.forEach(function(assembly) {
        assembly.image.classes.forEach(function(klass) {
            if (klass.name === "bl_GameManager") classes.bl_GameManager = klass;
            if (klass.name === "MFPSPlayer") classes.MFPSPlayer = klass;
            if (klass.name === "Camera") classes.Camera = klass;
            if (klass.name === "Vector3") classes.Vector3 = klass;
            if (klass.name === "GUI") classes.GUI = klass;
            if (klass.name === "Color") classes.Color = klass;
            if (klass.name === "Rect") classes.Rect = klass;
            if (klass.name === "Screen") classes.Screen = klass;
            if (klass.name === "MonoBehaviour") classes.MonoBehaviour = klass;
        });
    });
    
    if (!classes.bl_GameManager || !classes.MFPSPlayer || !classes.Camera || !classes.Vector3) {
        console.log("[-] Missing required classes! Retrying in 5s...");
        setTimeout(startESP, 5000);
        return;
    }
    
    console.log("[+] Found: bl_GameManager, MFPSPlayer, Camera, Vector3");
    
    if (classes.GUI && classes.Color && classes.Rect && classes.Screen) {
        console.log("[+] Found: GUI, Color, Rect, Screen - Visual ESP enabled!");
        setupVisualESP(classes);
    } else {
        console.log("[-] GUI classes missing - Console ESP only");
    }
    
    setupDataCollection(classes);
    console.log("[*] ESP active!");
}

function setupVisualESP(classes) {
    const onGUIMethod = classes.MonoBehaviour.methods.OnGUI;
    if (!onGUIMethod) {
        console.log("[-] OnGUI method not found");
        return;
    }
    
    Interceptor.attach(onGUIMethod.virtualAddress, {
        onEnter: function(args) {
            if (espData.players.length === 0) return;
            
            try {
                const redColor = Il2Cpp.Api.il2cpp_object_new(classes.Color.handle);
                Il2Cpp.Api.il2cpp_runtime_object_init(redColor);
                const colorObj = new Il2Cpp.Object(redColor);
                colorObj.fields.r.value = 1.0;
                colorObj.fields.g.value = 0.0;
                colorObj.fields.b.value = 0.0;
                colorObj.fields.a.value = 1.0;
                
                classes.GUI.methods.set_color.invoke(colorObj);
                
                const screenHeight = classes.Screen.methods.get_height.invoke();
                
                for (let i = 0; i < espData.players.length; i++) {
                    const p = espData.players[i];
                    if (!p || p.screenZ <= 0) continue;
                    
                    const boxW = 60;
                    const boxH = 100;
                    const x = p.screenX - boxW / 2;
                    const y = screenHeight - p.screenY - boxH;
                    
                    const rectObj = Il2Cpp.Api.il2cpp_object_new(classes.Rect.handle);
                    Il2Cpp.Api.il2cpp_runtime_object_init(rectObj);
                    const rect = new Il2Cpp.Object(rectObj);
                    rect.fields.m_XMin.value = x;
                    rect.fields.m_YMin.value = y;
                    rect.fields.m_Width.value = boxW;
                    rect.fields.m_Height.value = boxH;
                    
                    const label = p.name + " [" + p.health + "]";
                    classes.GUI.methods["Box"].overload("UnityEngine.Rect", "System.String").invoke(rect, Il2Cpp.String.from(label));
                }
            } catch (e) {
                console.log("[-] ESP draw error: " + e);
            }
        }
    });
    
    console.log("[+] Visual ESP hooked!");
}

function setupDataCollection(classes) {
    const getInstance = classes.bl_GameManager.methods.get_Instance;
    
    setInterval(function() {
        try {
            const gameManager = getInstance.invoke();
            if (!gameManager) return;
            
            const othersActors = gameManager.fields.OthersActorsInScene.value;
            if (!othersActors) return;
            
            const count = othersActors.size();
            if (count === 0) {
                espData.players = [];
                return;
            }
            
            const cameraRendered = gameManager.fields.CameraRendered.value;
            if (!cameraRendered) return;
            
            espData.players = [];
            
            for (let i = 0; i < count; i++) {
                try {
                    const player = othersActors.get(i);
                    if (!player) continue;
                    
                    const isAlive = player.fields.isAlive.value;
                    if (!isAlive) continue;
                    
                    const actor = player.fields.Actor.value;
                    if (!actor) continue;
                    
                    const position = actor.methods.get_position.invoke();
                    const screenPos = cameraRendered.methods.WorldToScreenPoint.invoke(position);
                    
                    let health = "?";
                    try {
                        const actorView = player.fields.m_actorView.value;
                        if (actorView) {
                            const go = actorView.methods.get_gameObject.invoke();
                            const refs = go.methods.GetComponent.invoke("bl_PlayerReferences");
                            if (refs) {
                                const hm = refs.fields.playerHealthManager.value;
                                if (hm) health = Math.floor(hm.fields.currentHealth.value);
                            }
                        }
                    } catch (e) {}
                    
                    espData.players.push({
                        name: player.fields.Name.value,
                        team: player.fields.Team.value,
                        health: health,
                        worldX: position.x,
                        worldY: position.y,
                        worldZ: position.z,
                        screenX: screenPos.x,
                        screenY: screenPos.y,
                        screenZ: screenPos.z
                    });
                } catch (e) {}
            }
            
            if (espData.players.length > 0) {
                console.log("[ESP] " + espData.players.length + " players visible");
            }
        } catch (e) {}
    }, 1000);
}

rpc.exports = {
    init: function(stage) {
        console.log('[*] Frida init - Stage: ' + stage);
        startESP();
    },
    dispose: function() {
        console.log('[*] ESP disposed');
    }
};

if (typeof rpc === 'undefined' || !rpc.exports) {
    startESP();
}
