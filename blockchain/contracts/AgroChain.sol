// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title AgroChain
 * @notice Immutable crop batch traceability on Ethereum Sepolia.
 *         Records are append-only; no edit or delete functions exist.
 * @dev    The contract stores crop batch metadata and lifecycle events.
 *         IMPORTANT: Farmer names stored here are  /illustrative and
 *         are not cryptographic proof of real identity. The QR code only
 *         identifies a batch; this contract holds the authoritative record.
 */
contract AgroChain {
    // ─── Enums ──────────────────────────────────────────────────────────────

    /**
     * @dev Fixed set of lifecycle stages. Mirrors the Journey event types.
     *      "Registered" is the initial stage set at batch creation.
     */
    enum Stage {
        Registered,      // 0 – set on registerBatch
        Harvested,       // 1
        WarehouseReceived, // 2
        InTransit,       // 3
        Delivered        // 4
    }

    // ─── Data Structures ────────────────────────────────────────────────────

    struct CropBatch {
        string  batchId;
        string  cropName;
        string  farmLocation;
        string  farmerName;
        uint256 harvestDate;    // unix timestamp (0 if not yet set)
        Stage   currentStage;
        address creator;
        bool    exists;         // sentinel – false means "not found"
    }

    struct JourneyEvent {
        string  batchId;
        Stage   eventType;
        string  location;
        uint256 timestamp;      // block.timestamp at recording time
        string  notes;
        address recordedBy;
        bytes32 docHash;        // optional SHA-256 of an off-chain document
    }

    // ─── Storage ─────────────────────────────────────────────────────────────

    mapping(string => CropBatch)       private _batches;
    mapping(string => JourneyEvent[])  private _events;

    /**
     * @dev Addresses authorised to add events to ANY batch.
     *      Typically the deployer adds authorised partners (warehouses, etc.).
     */
    address public owner;
    mapping(address => bool) public authorizedRecorders;

    // ─── Events ──────────────────────────────────────────────────────────────

    event BatchRegistered(
        string indexed batchId,
        string  cropName,
        string  farmLocation,
        string  farmerName,
        uint256 harvestDate,
        address indexed creator
    );

    event JourneyEventAdded(
        string  indexed batchId,
        Stage           eventType,
        string          location,
        uint256         timestamp,
        string          notes,
        address indexed recordedBy
    );

    event RecorderAuthorized(address indexed recorder);
    event RecorderRevoked(address indexed recorder);

    // ─── Modifiers ───────────────────────────────────────────────────────────

    modifier onlyOwner() {
        require(msg.sender == owner, "AgroChain: caller is not the owner");
        _;
    }

    modifier batchExists(string calldata batchId) {
        require(_batches[batchId].exists, "AgroChain: batch not found");
        _;
    }

    modifier canRecord(string calldata batchId) {
        require(
            msg.sender == _batches[batchId].creator ||
            authorizedRecorders[msg.sender] ||
            msg.sender == owner,
            "AgroChain: caller not authorised to add events"
        );
        _;
    }

    // ─── Constructor ─────────────────────────────────────────────────────────

    constructor() {
        owner = msg.sender;
        authorizedRecorders[msg.sender] = true; // owner is always authorised
    }

    // ─── Write Functions ─────────────────────────────────────────────────────

    /**
     * @notice Register a new crop batch.
     * @param batchId      Unique identifier (e.g. "AG001").
     * @param cropName     Name of the crop (e.g. "Tomatoes").
     * @param farmLocation Origin farm location.
     * @param farmerName   Illustrative farmer name ( ; not proof of identity).
     * @param harvestDate  Unix timestamp of harvest (0 if harvest not yet occurred).
     */
    function registerBatch(
        string calldata batchId,
        string calldata cropName,
        string calldata farmLocation,
        string calldata farmerName,
        uint256         harvestDate
    ) external {
        require(bytes(batchId).length > 0,   "AgroChain: batchId cannot be empty");
        require(bytes(cropName).length > 0,  "AgroChain: cropName cannot be empty");
        require(!_batches[batchId].exists,   "AgroChain: batch ID already registered");

        _batches[batchId] = CropBatch({
            batchId:      batchId,
            cropName:     cropName,
            farmLocation: farmLocation,
            farmerName:   farmerName,
            harvestDate:  harvestDate,
            currentStage: Stage.Registered,
            creator:      msg.sender,
            exists:       true
        });

        emit BatchRegistered(
            batchId,
            cropName,
            farmLocation,
            farmerName,
            harvestDate,
            msg.sender
        );
    }

    /**
     * @notice Append a journey event to an existing batch.
     *         Only the batch creator or an authorised recorder may call this.
     *         Records are APPEND-ONLY; history cannot be edited or deleted.
     * @param batchId   Target batch.
     * @param eventType Stage enum value.
     * @param location  Physical location of the event.
     * @param notes     Optional human-readable notes.
     * @param docHash   Optional SHA-256 of an off-chain supporting document.
     */
    function addJourneyEvent(
        string calldata batchId,
        Stage           eventType,
        string calldata location,
        string calldata notes,
        bytes32         docHash
    )
        external
        batchExists(batchId)
        canRecord(batchId)
    {
        require(bytes(location).length > 0, "AgroChain: location cannot be empty");

        JourneyEvent memory newEvent = JourneyEvent({
            batchId:    batchId,
            eventType:  eventType,
            location:   location,
            timestamp:  block.timestamp,
            notes:      notes,
            recordedBy: msg.sender,
            docHash:    docHash
        });

        _events[batchId].push(newEvent);

        // Update the batch's current stage to the latest event type
        _batches[batchId].currentStage = eventType;

        emit JourneyEventAdded(
            batchId,
            eventType,
            location,
            block.timestamp,
            notes,
            msg.sender
        );
    }

    /**
     * @notice Authorise an additional address to record events on any batch.
     */
    function authorizeRecorder(address recorder) external onlyOwner {
        authorizedRecorders[recorder] = true;
        emit RecorderAuthorized(recorder);
    }

    /**
     * @notice Revoke recorder authorisation.
     */
    function revokeRecorder(address recorder) external onlyOwner {
        authorizedRecorders[recorder] = false;
        emit RecorderRevoked(recorder);
    }

    // ─── Read Functions ──────────────────────────────────────────────────────

    /**
     * @notice Retrieve batch metadata.
     * @dev    The `exists` field is false for unknown batch IDs.
     *         Callers MUST check `exists` before trusting other fields.
     */
    function getBatch(string calldata batchId)
        external
        view
        returns (CropBatch memory)
    {
        return _batches[batchId]; // returns zeroed struct with exists=false if not found
    }

    /**
     * @notice Return the full, ordered journey for a batch.
     * @dev    Returns an empty array for unknown batch IDs.
     */
    function getJourneyEvents(string calldata batchId)
        external
        view
        returns (JourneyEvent[] memory)
    {
        return _events[batchId];
    }

    /**
     * @notice Convenience: return the count of journey events for a batch.
     */
    function getJourneyEventCount(string calldata batchId)
        external
        view
        returns (uint256)
    {
        return _events[batchId].length;
    }
}
