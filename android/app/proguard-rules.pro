# Keep Kotlin Serialization models & OkHttp classes intact
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.**
-keepclassmembers class kotlinx.serialization.json.** { *; }
-keep,includedescriptorclasses class com.quro.sql.data.model.**$$serializer { *; }
-keepclassmembers class com.quro.sql.data.model.** {
    *** Companion;
}
