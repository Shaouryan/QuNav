pluginManagement {
  val flutterSdkPath = { val properties = java.util.Properties(); file("local.properties").inputStream().use { properties.load(it) }; properties.getProperty("flutter.sdk") ?: error("flutter.sdk missing") }()
  includeBuild("$flutterSdkPath/packages/flutter_tools/gradle")
  repositories { google(); mavenCentral(); gradlePluginPortal() }
}
plugins { id("dev.flutter.flutter-plugin-loader") version "1.0.0" }
include(":app")
