Feature: Turn AI off

  "Use AI" is first in Settings, on from the start. Off, everything that calls the AI is hidden:
  I write my comics and upload my own pictures. Nothing I made or saved is lost (#1028).

  @REQ-1028-1
  Scenario: Settings without AI
    Given I saved my OpenAI key
    When I switch "Use AI" off in Settings
    Then Settings has only what isn't about the AI, also after I reload the page
    And switching "Use AI" on again shows my key as saved

  @REQ-1028-2
  Scenario: Start a comic without AI
    Given I switched "Use AI" off
    When I open my library
    Then it offers only "Write it yourself" and "New episode", and no key is asked for
    And the address of a kids comic opens "Write it yourself", with no "Generate style"

  @REQ-1028-3
  Scenario: A comic the AI made is mine to change by hand
    Given I made a comic from the article "https://example.com/article"
    And I switched "Use AI" off
    When I open its first panel
    Then nothing there draws or suggests
    And I can upload my own picture, and remove it again

  @REQ-1028-4
  Scenario: Add a panel without AI
    Given I made a comic from the article "https://example.com/article"
    And I switched "Use AI" off
    When I add a panel saying "Mira unfolds an old map" happens in it
    Then it is in the comic with those words, and nothing was sent to the AI

  @REQ-1028-5
  Scenario: The next episode is written by hand
    Given I made a comic from the article "https://example.com/article"
    And I switched "Use AI" off
    When I start its next episode and call it "The Way Home"
    Then the episode opens empty with the same characters, and nothing was sent to the AI

  @REQ-1028-6
  Scenario: A kids comic still opens
    Given I started a kids comic titled "Rain Day"
    And I switched "Use AI" off
    When I open its first panel to write in it
    Then I can write what happens, and nothing offers to draw
