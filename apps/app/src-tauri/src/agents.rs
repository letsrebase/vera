//! Making an agent, changing how it looks and where its jobs connect, over `vera_device::Gate`.

use tauri::State;
use vera_device::Failure;
use vera_protocol::{AgentId, Look};

use crate::door::Door;

#[tauri::command]
pub async fn create_agent(
    door: State<'_, Door>,
    name: String,
    look: Look,
) -> Result<AgentId, Failure> {
    door.gate.create_agent(name, look).await
}

#[tauri::command]
pub async fn change_look(door: State<'_, Door>, agent: AgentId, look: Look) -> Result<(), Failure> {
    door.gate.change_look(agent, look).await
}

#[tauri::command]
pub async fn change_reach(
    door: State<'_, Door>,
    agent: AgentId,
    reach: Option<Vec<String>>,
) -> Result<(), Failure> {
    door.gate.change_reach(agent, reach).await
}

/// What was written as one address of such a list, as the list keeps it, or nothing when it is none.
#[tauri::command]
pub fn reach_address(written: String) -> Option<String> {
    vera_domain::reach::entry(&written)
}
