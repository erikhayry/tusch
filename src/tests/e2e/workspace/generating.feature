Feature: The activity card while a panel image is made

  @REQ-301-1
  Scenario Outline: Making a panel image shows a card that says what is being made
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has a "<made as>" image and the comic is now "<now>"
    When I open panel 1 and press "<button>" while the AI is still working
    Then an activity card on the stage names panel 1, its title and the "<variants>" being made
    And it has a timer counting up from 0:00, the note "Stay in this comic. Leaving cancels it." and a "Cancel generation" button, and no other loader shows

    Examples:
      | made as                | now                    | button                 | variants               |
      | Portrait only          | Portrait only          | Generate new image     | portrait               |
      | Portrait and landscape | Portrait and landscape | Generate new image     | portrait and landscape |
      | Portrait only          | Portrait and landscape | Create landscape image | landscape              |
      | Landscape only         | Portrait and landscape | Create portrait image  | portrait               |

  @REQ-301-2
  Scenario Outline: The card takes focus without trapping it, and focus goes to the new image
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has <image>
    When I open panel 1 and press "<button>" while the AI holds its answer
    Then focus is on "Cancel generation" in the card, and Tab can leave the card
    When the AI answers
    Then the card gives way to the new image with no error, and focus is on the new image

    Examples:
      | image    | button             |
      | an image | Generate new image |
      | no image | Add Image          |

  @REQ-301-3
  Scenario: Cancel generation aborts the request and keeps the panel as it was
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has an image
    When I open panel 1 and press "Generate new image" while the AI is still working
    And I press "Cancel generation" in the activity card
    Then the card closes and the browser aborted the request
    And panel 1 is as it was, with no error and nothing to restore, also after a reload

  @REQ-301-4
  Scenario: Leaving the comic aborts the generation, and moving between panels doesn't
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has an image
    When I open panel 1 and press "Generate new image" while the AI is still working
    And I move to panel 2
    Then the request is still running, and the storyboard marks panel 1 as being drawn
    When I go to my library
    Then my library opens with no prompt, and the browser aborted the request
    And panel 1 is as it was, with no error and nothing to restore, also after a reload

  @REQ-301-5
  Scenario: Screen readers hear one announcement, not the timer
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has an image
    When I open panel 1 and press "Generate new image" while the AI is still working
    Then "Generating image. This can take a couple of minutes." is in a live region once, and the timer ticks outside any live region

  @REQ-447-4
  Scenario: Close gives the panel back once the card shows an error
    Given I made a comic from the article "https://example.com/article"
    When I generate a new image for panel 1 and it fails
    And I choose "Close" in the activity card
    Then the card closes, focus is on "Generate new image" and the panel keeps its image

  @REQ-447-5
  Scenario: The error is announced and takes focus
    Given I made a comic from the article "https://example.com/article"
    When I generate a new image for panel 1 and it fails
    Then focus is on "Try again" in the activity card, and a screen reader hears "Couldn't generate the image" and the error once

  @REQ-447-6
  Scenario: An unusable AI response shows a friendly message and details in the card
    Given I made a comic from the article "https://example.com/article"
    When I generate a new image for panel 1 and the AI returns no image
    Then the activity card shows "The AI didn't return an image. Try again." and a collapsed "Show details" with the technical message

  @REQ-468-4
  Scenario: A disabled button keeps the default cursor
    Given I made a comic from the article "https://example.com/article"
    And panel 1's image is being made
    When I move to panel 2
    Then its "Add Image" button is disabled, says why, and shows the default cursor
