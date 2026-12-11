allprojects { repositories { google(); mavenCentral() } }
val buildDir = rootProject.layout.buildDirectory
rootProject.layout.buildDirectory.value(buildDir.get().dir("root"))
subprojects { layout.buildDirectory.value(buildDir.get().dir(project.name)) }
tasks.register("clean", Delete::class) { delete(rootProject.layout.buildDirectory) }
