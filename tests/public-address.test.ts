import assert from "node:assert/strict";
import test from "node:test";
import { isNonPublicAddress } from "../server/publicAddress.js";

test("public IPv4 addresses remain eligible for bounded server-side checks", () => {
  for (const address of ["8.8.8.8", "1.1.1.1", "203.20.10.1"]) {
    assert.equal(isNonPublicAddress(address), false, address);
  }
});

test("non-public IPv4, carrier-grade NAT and special-purpose ranges are rejected", () => {
  for (const address of [
    "0.1.2.3", "10.0.0.1", "100.64.0.1", "100.127.255.254", "127.0.0.1",
    "169.254.169.254", "172.16.0.1", "172.31.255.254", "192.0.0.8", "192.168.1.1",
    "198.18.0.1", "198.51.100.4", "203.0.113.9", "224.0.0.1", "240.0.0.1",
  ]) {
    assert.equal(isNonPublicAddress(address), true, address);
  }
});

test("non-public IPv6 and IPv4-mapped private addresses are rejected", () => {
  for (const address of [
    "::", "::1", "::ffff:127.0.0.1", "fc00::1", "fd12::1", "fe80::1", "ff02::1",
    "2001:db8::1", "2001:0::1", "2002::1", "3fff::1", "1000::1",
  ]) {
    assert.equal(isNonPublicAddress(address), true, address);
  }
  assert.equal(isNonPublicAddress("2001:4860:4860::8888"), false);
});

test("expanded IPv6 spellings of documentation and benchmark ranges fail closed", () => {
  for (const address of [
    "2001:0db8:0000:0000:0000:0000:0000:0001",
    "2001:0002:0000:0000:0000:0000:0000:0001",
    "2001:0010:0000:0000:0000:0000:0000:0001",
    "2001:0020:0000:0000:0000:0000:0000:0001",
  ]) assert.equal(isNonPublicAddress(address), true, address);
});

test("invalid address values fail closed", () => {
  for (const address of ["", "not-an-address", "999.1.1.1"]) {
    assert.equal(isNonPublicAddress(address), true, address);
  }
});
