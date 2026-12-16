Feature: The dialog while a panel image is made

  @REQ-301-1
  Scenario Outline: Making a panel image opens a dialog that says what is being made
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has a "<made as>" image and the comic is now "<now>"
    When I open panel 1 and press "<button>" while the AI is still working
    Then a "Generating image…" dialog names panel 1, its title and the "<variants>" being made
    And it has a timer counting up from 0:00, a "Generating image" progress bar, a note and a "Cancel generation" button, and no other loader shows

    Examples:
      | made as                | now                    | button                 | variants               |
      | Portrait and landscape | Portrait and landscape | Generate new image     | portrait and landscape |
      | Portrait only          | Portrait only          | Generate new image     | portrait               |
      | Portrait only          | Portrait and landscape | Create landscape image | landscape              |
      | Landscape only         | Portrait and landscape | Create portrait image  | portrait               |

  @REQ-301-2
  Scenario Outline: The dialog holds focus and gives it back when it closes
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has <image> and the comic is now "Portrait and landscape"
    When I open panel 1 and press "<button>" while the AI holds its answer
    Then focus stays on "Cancel generation" through Tab, Shift+Tab and Escape
    When the AI answers
    Then the dialog closes, the new image shows with no error, and focus is on <focus>

    Examples:
      | image                              | button             | focus                  |
      | a "Portrait and landscape" image   | Generate new image | "Generate new image"   |
      | no image                           | Add Image          | the panel's heading    |

  @REQ-301-3
  Scenario: Cancel generation aborts the request and keeps the panel as it was
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has a "Portrait and landscape" image and the comic is now "Portrait and landscape"
    When I open panel 1 and press "Generate new image" while the AI is still working
    And I press "Cancel generation" in the dialog
    Then the dialog closes and the browser aborted the request
    And panel 1 is as it was, with no error and nothing to restore, also after a reload

  @REQ-301-4
  Scenario: Leaving the panel page aborts the generation
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has a "Portrait and landscape" image and the comic is now "Portrait and landscape"
    When I open panel 1 from the comic page and press "Generate new image" while the AI is still working
    And I go back
    Then the comic page opens with no prompt, and the browser aborted the request
    And panel 1 is as it was, with no error and nothing to restore, also after a reload

  @REQ-301-5
  Scenario: Screen readers hear one announcement, not the timer
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has a "Portrait and landscape" image and the comic is now "Portrait and landscape"
    When I open panel 1 and press "Generate new image" while the AI is still working
    Then "Generating image. This can take a couple of minutes." is in a live region once, and the timer ticks outside any live region

  @REQ-301-6
  Scenario Outline: Reduced motion slows the spinner
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has a "Portrait and landscape" image and the comic is now "Portrait and landscape"
    And my system asks for <motion> motion
    When I open panel 1 and press "Generate new image" while the AI is still working
    Then the dialog's spinner turns once every <seconds> s

    Examples:
      | motion      | seconds |
      | full        | 1       |
      | reduced     | 2.4     |
