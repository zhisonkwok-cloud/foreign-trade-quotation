# Bundled offline fonts

Noto Sans SC and Noto Sans Arabic are distributed under the SIL Open Font License; see the two accompanying OFL files.

- SC OTF: https://github.com/notofonts/noto-cjk/blob/main/Sans/SubsetOTF/SC/NotoSansSC-Regular.otf
- SC TTF source: https://github.com/notofonts/noto-cjk/blob/main/Sans/Variable/TTF/Subset/NotoSansSC-VF.ttf
- Arabic TTF: https://github.com/notofonts/noto-fonts/blob/main/hinted/ttf/NotoSansArabic/NotoSansArabic-Regular.ttf

The SC TTF is a static weight-400 instance made with FontTools 4.68.0 (`instantiateVariableFont` with `updateFontNames=True`). PDF uses the OTF; editable Word embeds the TTF. No font is installed into the operating system by the application.

Office applications control their own font substitution and pagination. The PDF preview and PDF export use the bundled fonts and the same layout engine.

Latin PDF text uses the Roboto font files already bundled by the existing pdfmake dependency (`pdfmake/build/vfs_fonts`). Regular and Medium provide real body/heading weight contrast; CJK and Arabic text keep the local Noto fallbacks. No external font service or new dependency is used.
