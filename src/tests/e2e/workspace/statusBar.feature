Feature: Drawing and failures in the status bar

  @REQ-804-1
  Scenario Outline: Drawing shows in the status bar and on the panel
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has a "<made as>" image and the comic is now "<now>"
    When I open Redraw on panel 1 and press "<button>" while the AI is still working
    Then panel 1 is dimmed with "Drawing" and the time on it
    And the status bar above the bottom bar names panel 1, its title and the "<variants>" being made, with a timer from 0:00, the note "Stay in this comic. Leaving cancels it.", "Notify me when it's done" and "Cancel generation"
    And no other loader shows

    Examples:
      | made as                | now                    | button                 | variants               |
      | Portrait only          | Portrait only          | Redraw                 | portrait               |
      | Portrait and landscape | Portrait and landscape | Redraw                 | portrait and landscape |
      | Portrait only          | Portrait and landscape | Create landscape image | landscape              |

  @REQ-804-2
  Scenario: Focus stays with me while it draws, and goes to the new image only from the box
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has an image
    When I redraw panel 1 while the AI holds its answer
    Then focus is where it was, and a screen reader hears "Generating image. This can take a couple of minutes." once
    When the AI answers
    Then the new image shows with no error, and focus is on panel 1's new image
    When I redraw panel 1 again and select panel 2 while it draws, and the AI answers
    Then focus stays in panel 2 and a screen reader hears that panel 1 is ready

  @REQ-804-3
  Scenario: The rest of the comic stays usable while it draws
    Given I made a comic from the article "https://example.com/article"
    When I redraw panel 1 while the AI is still working
    And I select panel 2 and change its first caption to "Later that night"
    Then panel 2's caption is "Later that night" and the status bar still shows panel 1 being drawn

  @REQ-804-4
  Scenario: A failure stays in the status bar and takes focus
    Given I made a comic from the article "https://example.com/article"
    When I generate a new image for panel 1 and it fails
    Then the status bar says "Couldn't generate the image" and shows the error, with "Try again" and "Close", and no timer or "Cancel generation"
    And focus is on "Try again", and a screen reader hears it once
    And it stays when I select another panel

  @REQ-804-5
  Scenario: Close gives the panel back once the status bar shows an error
    Given I made a comic from the article "https://example.com/article"
    When I generate a new image for panel 1 and it fails
    And I choose "Close" in the status bar
    Then the status bar closes, focus is on "Redraw" and the panel keeps its image

  @REQ-804-6
  Scenario: A drawing shows on every tab on a phone
    Given I made a comic from the article "https://example.com/article"
    When I start an image for its first panel on a phone and switch to the "Pages" tab while it runs
    Then the status bar with "Cancel generation" shows above the bottom of the screen
