#!/bin/sh
# Ollama model initialization script
# Waits for Ollama server to be ready, then pulls TinyLlama model

echo "⏳ Waiting for Ollama server to be ready..."

MAX_RETRIES=30
RETRY_COUNT=0

while [ $RETRY_COUNT -lt $MAX_RETRIES ]; do
    if curl -s http://ollama:11434/api/tags > /dev/null 2>&1; then
        echo "✅ Ollama server is ready!"
        break
    fi
    RETRY_COUNT=$((RETRY_COUNT + 1))
    echo "   Attempt $RETRY_COUNT/$MAX_RETRIES - waiting 5s..."
    sleep 5
done

if [ $RETRY_COUNT -eq $MAX_RETRIES ]; then
    echo "❌ Ollama server not available after $MAX_RETRIES attempts"
    exit 1
fi

# Check if model already exists
echo "🔍 Checking for tinyllama model..."
MODELS=$(curl -s http://ollama:11434/api/tags)

if echo "$MODELS" | grep -q "tinyllama"; then
    echo "✅ TinyLlama model already available!"
else
    echo "📥 Pulling TinyLlama model (this may take a few minutes on first run)..."
    curl -s http://ollama:11434/api/pull -d '{"name": "tinyllama"}' | while read -r line; do
        STATUS=$(echo "$line" | grep -o '"status":"[^"]*"' | cut -d'"' -f4)
        if [ -n "$STATUS" ]; then
            echo "   $STATUS"
        fi
    done
    echo "✅ TinyLlama model pulled successfully!"
fi

echo "🚀 Ollama + TinyLlama ready for AI insights generation"
