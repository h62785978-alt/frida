console.log("[*] MFPS ESP - Starting...");

function showNotification(message) {
    try {
        Java.perform(function() {
            const Context = Java.use("android.content.Context");
            const Toast = Java.use("android.widget.Toast");
            const ActivityThread = Java.use("android.app.ActivityThread");
            const context = ActivityThread.currentApplication().getApplicationContext();
            
            Java.scheduleOnMainThread(function() {
                Toast.makeText(context, Java.use("java.lang.String").$new(message), Toast.LENGTH_LONG.value).show();
            });
        });
    } catch (e) {
        console.log("[-] Notification error: " + e);
    }
}

showNotification("Frida Gadget Loaded!");
console.log("[+] Frida Gadget loaded!");

let espData = {
    players: [],
    enabled: false
};

let il2cppApi = {};
let classes = {};

function waitForLibIl2Cpp() {
    return new Promise((resolve) => {
        console.log("[*] Waiting for libil2cpp.so...");
        const checkInterval = setInterval(() => {
            const lib = Process.findModuleByName("libil2cpp.so");
            if (lib) {
                clearInterval(checkInterval);
                console.log("[+] libil2cpp.so found at: " + lib.base);
                showNotification("libil2cpp.so loaded!");
                resolve(lib);
            }
        }, 500);
    });
}

function initIl2CppApi(lib) {
    console.log("[*] Initializing IL2CPP API...");
    
    il2cppApi.domain_get = new NativeFunction(
        lib.base.add(0x1234), 'pointer', []
    );
    
    il2cppApi.domain_get_assemblies = new NativeFunction(
        Module.findExportByName("libil2cpp.so", "il2cpp_domain_get_assemblies"),
        'pointer', ['pointer', 'pointer']
    );
    
    il2cppApi.assembly_get_image = new NativeFunction(
        Module.findExportByName("libil2cpp.so", "il2cpp_assembly_get_image"),
        'pointer', ['pointer']
    );
    
    il2cppApi.image_get_class_count = new NativeFunction(
        Module.findExportByName("libil2cpp.so", "il2cpp_image_get_class_count"),
        'uint32', ['pointer']
    );
    
    il2cppApi.image_get_class = new NativeFunction(
        Module.findExportByName("libil2cpp.so", "il2cpp_image_get_class"),
        'pointer', ['pointer', 'uint32']
    );
    
    il2cppApi.class_get_name = new NativeFunction(
        Module.findExportByName("libil2cpp.so", "il2cpp_class_get_name"),
        'pointer', ['pointer']
    );
    
    il2cppApi.class_get_methods = new NativeFunction(
        Module.findExportByName("libil2cpp.so", "il2cpp_class_get_methods"),
        'pointer', ['pointer', 'pointer']
    );
    
    il2cppApi.method_get_name = new NativeFunction(
        Module.findExportByName("libil2cpp.so", "il2cpp_method_get_name"),
        'pointer', ['pointer']
    );
    
    il2cppApi.runtime_invoke = new NativeFunction(
        Module.findExportByName("libil2cpp.so", "il2cpp_runtime_invoke"),
        'pointer', ['pointer', 'pointer', 'pointer', 'pointer']
    );
    
    console.log("[+] IL2CPP API initialized!");
    showNotification("IL2CPP API ready!");
}

function findClass(className) {
    console.log("[*] Searching for class: " + className);
    
    const domain = il2cppApi.domain_get();
    const sizePtr = Memory.alloc(Process.pointerSize);
    const assemblies = il2cppApi.domain_get_assemblies(domain, sizePtr);
    const assemblyCount = sizePtr.readUInt();
    
    for (let i = 0; i < assemblyCount; i++) {
        const assembly = assemblies.add(i * Process.pointerSize).readPointer();
        const image = il2cppApi.assembly_get_image(assembly);
        const classCount = il2cppApi.image_get_class_count(image);
        
        for (let j = 0; j < classCount; j++) {
            const klass = il2cppApi.image_get_class(image, j);
            const namePtr = il2cppApi.class_get_name(klass);
            const name = namePtr.readCString();
            
            if (name === className) {
                console.log("[+] Found class: " + className);
                return klass;
            }
        }
    }
    
    return null;
}

async function startESP() {
    const lib = await waitForLibIl2Cpp();
    
    try {
        initIl2CppApi(lib);
        
        console.log("[*] Finding MFPS classes...");
        showNotification("Finding game classes...");
        
        classes.bl_GameManager = findClass("bl_GameManager");
        
        if (!classes.bl_GameManager) {
            console.log("[-] bl_GameManager not found! Retrying in 5s...");
            showNotification("Classes not found, retrying...");
            setTimeout(startESP, 5000);
            return;
        }
        
        console.log("[+] Found bl_GameManager!");
        showNotification("ESP Active!");
        
        espData.enabled = true;
        
        setInterval(function() {
            if (!espData.enabled) return;
            console.log("[ESP] Running... (basic mode)");
        }, 5000);
        
    } catch (e) {
        console.log("[-] Error: " + e);
        showNotification("ESP Error: " + e.message);
        setTimeout(startESP, 5000);
    }
}

rpc.exports = {
    init: function(stage) {
        console.log('[*] Frida Gadget init - Stage: ' + stage);
        showNotification("Frida Stage: " + stage);
        
        if (stage === "early") {
            console.log("[*] Early stage - waiting...");
        } else {
            setTimeout(startESP, 2000);
        }
    },
    dispose: function() {
        console.log('[*] ESP disposed');
        espData.enabled = false;
    }
};

setTimeout(startESP, 3000);
