Feature: Errors in the progress dialog

  @REQ-447-1
  Scenario Outline: A failed generation shows the error in the dialog
    Given I made a comic from the article "https://example.com/article"
    When I <start> and it fails
    Then the dialog says "<title>" and shows the error
    And it has a "Try again" and a "Close" button, and no timer, progress bar or "Cancel generation"

    Examples:
      | start                            | title                       |
      | create another comic             | Couldn't create the comic   |
      | generate a new image for panel 1 | Couldn't generate the image |
      | add a panel after panel 1                  | Couldn't add the panel     |
      | fix the first character's crop for panel 1 | Couldn't fix the crop      |
      | save the key "sk-new-key" on Settings      | Couldn't check the API key |

  @REQ-447-2
  Scenario Outline: Try again sends the same request again
    Given I made a comic from the article "https://example.com/article"
    When I <start> and it fails the first time
    And I choose "Try again"
    Then the dialog shows the timer from "0:00" and "Cancel generation" again
    And the same <input> is sent again, and when it finishes <result>

    Examples:
      | start                                                                                        | input                  | result                      |
      | create a comic from the story "A cat on the moon who wants to go home"                      | story                  | the new comic opens         |
      | generate a new cover with the instructions "Make it blue"                                    | instructions           | the new cover shows         |
      | attach a PNG photo and generate a new image for panel 1 with the instructions "Make it blue" | instructions and photo | panel 1 shows the new image |
      | add a panel after panel 1 with the instruction "The cat steals the map" | instruction | panel 2 shows                                  |
      | fix the first character's crop for panel 1                              | panel image | the crop dialog offers "Undo crop fix"         |
      | save the key "sk-new-key" on Settings                                   | key         | I see "Key saved. You can now create a comic." |

  @REQ-447-3
  Scenario: Close keeps what I typed and leaves no error on the page
    When I create a comic from the article "https://example.com/article" and it fails
    And I choose "Close"
    Then the dialog closes and focus is back on "Create comic"
    And the form still holds "https://example.com/article"
    And the page shows no error

  @REQ-447-4
  Scenario: Escape closes the dialog once it shows an error
    Given I made a comic from the article "https://example.com/article"
    When I generate a new image for panel 1 and it fails
    And I press Escape
    Then the dialog closes, focus is back on "Generate new image" and the panel keeps its image

  @REQ-447-5
  Scenario: The error is announced and takes focus
    Given I made a comic from the article "https://example.com/article"
    When I generate a new image for panel 1 and it fails
    Then focus is on "Try again" and a screen reader hears "Couldn't generate the image" and the error once
    And Tab stays inside the dialog

  @REQ-447-6
  Scenario: An unusable AI response shows a friendly message and details in the dialog
    Given I made a comic from the article "https://example.com/article"
    When I generate a new image for panel 1 and the AI returns no image
    Then the dialog shows "The AI didn't return an image. Try again." and a collapsed "Show details" with the technical message
