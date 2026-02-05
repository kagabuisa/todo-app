#!/usr/bin/env python3
import pathlib
import webbrowser

index = pathlib.Path(__file__).resolve().parent / "index.html"
webbrowser.open(index.as_uri())
print(f"Opened {index}")
