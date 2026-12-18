import java.lang.instrument.ClassFileTransformer;
import java.lang.instrument.Instrumentation;
import java.security.ProtectionDomain;
import jdk.internal.org.objectweb.asm.ClassReader;
import jdk.internal.org.objectweb.asm.ClassVisitor;
import jdk.internal.org.objectweb.asm.ClassWriter;
import jdk.internal.org.objectweb.asm.MethodVisitor;
import jdk.internal.org.objectweb.asm.Opcodes;

/** Injects the selected local skin into the offline profile texture map. */
public final class SkinAgent {
  private SkinAgent() {}
  public static void premain(String args, Instrumentation instrumentation) {
    instrumentation.addTransformer(new Transformer(), false);
  }

  private static final class Transformer implements ClassFileTransformer {
    @Override
    public byte[] transform(ClassLoader loader, String className, Class<?> redefining,
                             ProtectionDomain domain, byte[] original) {
      if (!"com/mojang/authlib/yggdrasil/YggdrasilMinecraftSessionService".equals(className)) return null;
      try {
        ClassReader reader = new ClassReader(original);
        ClassWriter writer = new ClassWriter(reader, ClassWriter.COMPUTE_MAXS);
        reader.accept(new ClassVisitor(Opcodes.ASM7, writer) {
          @Override
          public MethodVisitor visitMethod(int access, String name, String descriptor,
                                           String signature, String[] exceptions) {
            MethodVisitor visitor = super.visitMethod(access, name, descriptor, signature, exceptions);
            if (!"getTextures".equals(name)
                || !descriptor.startsWith("(Lcom/mojang/authlib/GameProfile;Z)Ljava/util/Map;")) return visitor;
            return new MethodVisitor(Opcodes.ASM7, visitor) {
              @Override
              public void visitInsn(int opcode) {
                if (opcode == Opcodes.ARETURN) {
                  // Stack: returned texture map. Pass profile + map through our reflection-only hook.
                  super.visitVarInsn(Opcodes.ALOAD, 1);
                  super.visitInsn(Opcodes.SWAP);
                  super.visitMethodInsn(Opcodes.INVOKESTATIC, "SkinHook", "apply",
                      "(Ljava/lang/Object;Ljava/lang/Object;)Ljava/lang/Object;", false);
                  super.visitTypeInsn(Opcodes.CHECKCAST, "java/util/Map");
                }
                super.visitInsn(opcode);
              }
            };
          }
        }, 0);
        return writer.toByteArray();
      } catch (Throwable error) {
        error.printStackTrace();
        return null;
      }
    }
  }
}
