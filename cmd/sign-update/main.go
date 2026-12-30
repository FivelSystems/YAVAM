package main

import (
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"fmt"
	"os"

	"yavam/pkg/updater"
)

func main() {
	if len(os.Args) < 2 {
		fmt.Println("Usage: sign-update <file-to-sign>")
		os.Exit(1)
	}
	if err := signFile(os.Args[1], os.Getenv("UPDATER_PRIVATE_KEY")); err != nil {
		fmt.Printf("Error: %v\n", err)
		os.Exit(1)
	}
}

// signFile writes the signature next to the file. It fails when the app would
// reject that signature, because such a release could not be installed as an update.
func signFile(path, privateKeyBase64 string) error {
	if privateKeyBase64 == "" {
		return fmt.Errorf("UPDATER_PRIVATE_KEY environment variable not set")
	}
	privateKey, err := base64.StdEncoding.DecodeString(privateKeyBase64)
	if err != nil {
		return fmt.Errorf("decoding private key: %w", err)
	}
	if len(privateKey) != ed25519.PrivateKeySize {
		return fmt.Errorf("invalid private key size: %d", len(privateKey))
	}
	data, err := os.ReadFile(path)
	if err != nil {
		return err
	}

	digest := sha256.Sum256(data)
	signature := base64.StdEncoding.EncodeToString(ed25519.Sign(privateKey, digest[:]))
	if err := updater.VerifySignature(data, signature); err != nil {
		return fmt.Errorf("the private key does not match the public key built into the app: %w", err)
	}

	signaturePath := path + ".sig"
	if err := os.WriteFile(signaturePath, []byte(signature), 0644); err != nil {
		return err
	}
	fmt.Printf("Signed %s -> %s\n", path, signaturePath)
	return nil
}
