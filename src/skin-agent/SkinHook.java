import java.lang.reflect.Constructor;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

/** Kept free of Authlib compile-time dependencies so it works across supported game versions. */
public final class SkinHook {
  private SkinHook() {}

  @SuppressWarnings({"rawtypes", "unchecked"})
  public static Object apply(Object profile, Object originalTextures) {
    String expectedUuid = System.getProperty("emberblock.skin.uuid", "");
    String skinUrl = System.getProperty("emberblock.skin.url", "");
    if (expectedUuid.isEmpty() || skinUrl.isEmpty() || profile == null) return originalTextures;
    try {
      Object profileId = profile.getClass().getMethod("getId").invoke(profile);
      if (profileId == null || !expectedUuid.equalsIgnoreCase(profileId.toString())) return originalTextures;

      ClassLoader loader = profile.getClass().getClassLoader();
      Class<?> typeClass = Class.forName("com.mojang.authlib.minecraft.MinecraftProfileTexture$Type", true, loader);
      Object skinType = Enum.valueOf((Class<? extends Enum>) typeClass.asSubclass(Enum.class), "SKIN");
      Class<?> textureClass = Class.forName("com.mojang.authlib.minecraft.MinecraftProfileTexture", true, loader);
      Constructor<?> constructor = textureClass.getConstructor(String.class, Map.class);
      Object localSkin = constructor.newInstance(skinUrl, Collections.emptyMap());

      Map textures = originalTextures instanceof Map ? new HashMap((Map) originalTextures) : new HashMap();
      textures.put(skinType, localSkin);
      return textures;
    } catch (Throwable error) {
      error.printStackTrace();
      return originalTextures;
    }
  }
}
