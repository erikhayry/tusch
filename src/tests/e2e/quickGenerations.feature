Feature: The progress dialog for panels, crops and keys

  @REQ-449-1
  Scenario Outline: Adding a panel, fixing a crop or saving a key opens the progress dialog
    Given I made a comic from the article "https://example.com/article"
    When I <start> while the AI is still working
    Then a "<title>" dialog has a timer counting up from 0:00, a "<progress>" progress bar, the note "Usually takes less than a minute. Stay on this page." and a "Cancel generation" button, and no other loader shows

    Examples:
      | start                                                                   | title             | progress         |
      | add a panel after panel 1 with the instruction "The cat steals the map" | Adding panel…     | Adding panel     |
      | fix the first character's crop for panel 1                              | Fixing crop…      | Fixing crop      |
      | save the key "sk-new-key" on Settings                                   | Checking API key… | Checking API key |

  @REQ-449-2
  Scenario Outline: Cancel generation aborts the request and changes nothing
    Given I made a comic from the article "https://example.com/article"
    When I <start> while the AI is still working
    And I press "Cancel generation" in the dialog
    Then the dialog closes, the browser aborted the request and <unchanged>, with no error on the page

    Examples:
      | start                                                                   | unchanged                           |
      | add a panel after panel 1 with the instruction "The cat steals the map" | the comic still has the same panels |
      | fix the first character's crop for panel 1                              | both crops are unchanged            |
      | save the key "sk-new-key" on Settings                                   | no key is saved                     |

  @REQ-449-3
  Scenario: Close after a failed panel reopens the popup with my instruction
    Given I made a comic from the article "https://example.com/article"
    When I add a panel after panel 1 with the instruction "The cat steals the map" and it fails
    And I choose "Close"
    Then the "Add panel after panel 1" popup is open again with "The cat steals the map" in its field, and focus is in that field
    And the comic still has the same panels and the page shows no error

  @REQ-449-4
  Scenario Outline: Close after a failed crop fix or key check gives focus back
    Given I made a comic from the article "https://example.com/article"
    When I <start> and it fails
    And I choose "Close"
    Then the dialog closes, focus is back on "<button>" and <kept>
    And the page shows no error

    Examples:
      | start                                      | button   | kept                                   |
      | fix the first character's crop for panel 1 | Fix crop | both crops are unchanged               |
      | save the key "sk-new-key" on Settings      | Save key | the key field still holds "sk-new-key" |

  @REQ-449-5
  Scenario Outline: A key OpenAI rejects, or no key, is not shown as a failure
    Given I have no OpenAI key saved
    When I save <key> on Settings
    Then the dialog closes by itself, and "<message>" shows under the key field with no "Try again"

    Examples:
      | key            | message                                                |
      | an invalid key | OpenAI didn't accept this key. Check it and try again. |
      | an empty key   | Enter your OpenAI API key.                             |
